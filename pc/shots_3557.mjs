#!/usr/bin/env node
// Screenshots of the #3557 complete-fit screens from the real site: the repo's
// e2e stack (Django on seeded SQLite + Astro dev server), seed_3557.py on top,
// then Playwright's Chromium at desktop (1280x900) and phone (390x844) widths.
//
//   node shots_3557.mjs --repo ~/minmatar.org --out <folder> [--keep-running] [--no-shots]
//
// --keep-running leaves the site up afterwards and prints sign-in links;
// Ctrl+C stops it. --no-shots skips the browser (only starts and seeds).

import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const HERE = dirname(fileURLToPath(import.meta.url))
const { values: args } = parseArgs({
    options: {
        repo: { type: 'string', default: join(homedir(), 'minmatar.org') },
        out: { type: 'string', default: join(homedir(), '3557 screenshots') },
        work: { type: 'string', default: join(homedir(), '.cache/minmatar-3557') },
        'keep-running': { type: 'boolean', default: false },
        'no-shots': { type: 'boolean', default: false },
    },
})
const REPO = resolve(args.repo)
process.env.E2E_PYTHON ??= join(REPO, 'backend/.venv/bin/python')
rmSync(args.work, { recursive: true, force: true })
mkdirSync(args.out, { recursive: true })

const { start_stack } = await import(pathToFileURL(join(REPO, 'frontend/app/testing/e2e/stack.mjs')).href)

console.log('Starting the backend and website on test data...')
const stack = await start_stack({ root: REPO, work_dir: args.work })
const seeded = spawnSync(process.env.E2E_PYTHON, ['manage.py', 'shell', '--settings=app.settings_e2e'], {
    cwd: join(REPO, 'backend'),
    input: readFileSync(join(HERE, 'seed_3557.py')),
    env: { ...process.env, E2E_DB: join(args.work, 'e2e.sqlite3') },
    encoding: 'utf8',
})
if (seeded.status !== 0) {
    stack.stop()
    throw new Error(`seed_3557.py failed:\n${seeded.stdout}\n${seeded.stderr}`)
}
const seed = JSON.parse(seeded.stdout.trim().split('\n').pop())
const contract_path = `/industry/orders/contract?order_id=${seed.order_id}&item_id=${seed.item_id}&assignment_id=${seed.assignment_id}`
console.log(`Site is up. Test order #${seed.order_id} has the "Fleet Tackle" Rifter fit.`)

const failures = []
if (!args['no-shots']) {
    const { chromium } = await import(pathToFileURL(join(REPO, 'frontend/app/node_modules/playwright/index.mjs')).href)
    const browser = await chromium.launch()
    const WIDTHS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } }

    async function shot(name, width, path, { persona = 'admin', steps = async () => {}, full = false } = {}) {
        const context = await browser.newContext({ viewport: WIDTHS[width], baseURL: stack.base_url })
        await context.addCookies([{ name: 'auth_token', value: stack.personas[persona].token, url: stack.base_url }])
        const page = await context.newPage()
        try {
            // networkidle can wait on item icons from the EVE image server; the page is usable once loaded.
            await page.goto(path, { waitUntil: 'load', timeout: 180_000 })
            await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
            await steps(page)
            await page.waitForTimeout(1000)
            await page.screenshot({ path: join(args.out, `${name} - ${width}.png`), fullPage: full })
            console.log(`  saved: ${name} - ${width}.png`)
        } catch (error) {
            failures.push(`${name} - ${width}: ${error.message.split('\n')[0]}`)
            console.log(`  skipped: ${name} - ${width} (${error.message.split('\n')[0]})`)
        } finally {
            await context.close()
        }
    }

    const paste = async (page, eft) => {
        await page.getByRole('button', { name: 'Import fit' }).first().click()
        await page.locator('#import_fit_eft').fill(eft)
        await page.locator('#import-fit-check [data-fit-check]').waitFor({ state: 'attached', timeout: 30_000 })
        await page.waitForTimeout(500)
    }
    const BAD = seed.eft.replace('Warp Disruptor II', 'Warp Disruptr II').replace('Stasis Webifier II', 'Stasis Webber II')
    const open_claim = async (page) => {
        await page.getByRole('button', { name: 'Actions' }).first().click()
        await page.getByRole('button', { name: /^(Claim|Update claim)$/ }).first().click()
        await page.getByText('Each unit is a complete fit').first().waitFor({ timeout: 15_000 })
    }

    console.log(`Taking screenshots into: ${args.out}`)
    for (const width of ['desktop', 'phone']) {
        await shot('01 import dialog', width, '/industry/orders/create', { steps: (page) => paste(page, seed.eft) })
        await shot('02 import with unknown items', width, '/industry/orders/create', { steps: (page) => paste(page, BAD) })
        await shot('03 create page with fit line', width, '/industry/orders/create', {
            full: true,
            steps: async (page) => {
                await paste(page, seed.eft)
                await page.getByRole('button', { name: 'Add fit to order' }).click()
                await page.waitForTimeout(1500)
            },
        })
        await shot('04 orders board', width, '/industry/orders/', { full: true })
        await shot('05 order detail with fit contents', width, `/industry/orders/${seed.order_id}/`, {
            full: true,
            steps: async (page) => page.locator('.order-fit-contents summary').first().click(),
        })
        await shot('06 claim dialog', width, `/industry/orders/${seed.order_id}/`, { persona: 'member', steps: open_claim })
        await shot('07 contract page', width, contract_path, { full: true })
    }
    await browser.close()
    console.log(failures.length
        ? `\n${14 - failures.length} of 14 screenshots saved. Skipped:\n  ${failures.join('\n  ')}`
        : '\nAll 14 screenshots saved.')
}

if (!args['keep-running']) {
    stack.stop()
    process.exit(failures.length ? 1 : 0)
}

const base = stack.base_url
const sign_in = (persona) => `${base}/auth/login?token=${stack.personas[persona].token}`
console.log(`
==================================================================
The site is running. Open these in Chrome on Windows.

1. Sign in first (open one of these links once):
   Admin (can do everything):
   ${sign_in('admin')}

   Member (a regular pilot, good for trying a claim):
   ${sign_in('member')}

   To switch, open the other link.

2. Then open:
   Create an order (Import fit button): ${base}/industry/orders/create
   Orders board:                        ${base}/industry/orders/
   The test fit order:                  ${base}/industry/orders/${seed.order_id}/
   Its contract page (admin's claim):   ${base}${contract_path}

   Fit to paste into Import fit:

${seed.eft.trim()}

If a page won't open, try "localhost" in place of 127.0.0.1.
Item pictures come from the EVE image server, so they need internet.
Data is test data only and is wiped next time you run this.

To stop the site: click this window and press Ctrl+C.
==================================================================
`)

const shutdown = () => {
    console.log('\nStopping the site...')
    stack.stop()
    process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
setInterval(() => {}, 1 << 30)

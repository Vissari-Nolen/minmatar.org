# PC tools for trying minmatar.org changes locally

Scripts for running the minmatar.org site on test data in WSL Ubuntu on Windows.
This branch holds only these tools; the site's code is on the other branches.

- `pc/setup.sh`: one-time setup. Installs Python 3.10 (uv), Node.js 22, the site's
  packages and Playwright's Chromium inside Ubuntu, and checks out
  `feat/3557-fit-import` in `~/minmatar.org`.
- `pc/run_3557.sh`: starts the site on test data with a complete-fit order (#3557),
  saves 14 screenshots (desktop and phone width) to "3557 screenshots" on the
  Windows desktop, then keeps the site running at http://127.0.0.1:4390 and prints
  sign-in links for the test admin and member. Ctrl+C stops it.
- `pc/shots_3557.mjs`, `pc/seed_3557.py`: what `run_3557.sh` runs.

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Vissari-Nolen/minmatar.org/tools/pc-dev/pc/setup.sh)
bash ~/minmatar-pc/run_3557.sh
```

"""Seed the e2e database with a complete-fit order for #3557 screenshots.

Run after seed_e2e, against the same E2E_DB:
    E2E_DB=<db> python manage.py shell --settings=app.settings_e2e < seed_3557.py
Prints {"order_id", "item_id", "assignment_id"} as JSON on the last line.
"""

import json
from datetime import timedelta
from decimal import Decimal
import uuid

from django.contrib.auth.models import User
from django.utils import timezone
from eveuniverse.models import EveCategory, EveGroup, EveType

from eveonline.models import EveCharacter, EveLocation
from industry.models import (
    IndustryOrder,
    IndustryOrderItem,
    IndustryOrderItemAssignment,
)
from onboarding.models import (
    OnboardingProgram,
    OnboardingProgramType,
    UserOnboardingAcknowledgment,
)

GROUPS = {
    # group id: (category id, group name)
    25: (6, "Frigate"),
    55: (7, "Projectile Weapon"),
    52: (7, "Warp Scrambler"),
    65: (7, "Stasis Web"),
    46: (7, "Propulsion Module"),
    83: (8, "Projectile Ammo"),
    100: (18, "Combat Drone"),
}
TYPES = (
    (587, "Rifter", 25),
    (2873, "200mm AutoCannon II", 55),
    (3244, "Warp Disruptor II", 52),
    (527, "Stasis Webifier II", 65),
    (440, "5MN Microwarpdrive II", 46),
    (21894, "Republic Fleet EMP S", 83),
    (2486, "Warrior II", 100),
)
EFT = """[Rifter, Fleet Tackle]

5MN Microwarpdrive II
Warp Disruptor II
Stasis Webifier II

200mm AutoCannon II, Republic Fleet EMP S
200mm AutoCannon II, Republic Fleet EMP S
200mm AutoCannon II, Republic Fleet EMP S

Warrior II x1

Republic Fleet EMP S x400
"""

for group_id, (cat_id, name) in GROUPS.items():
    cat, _ = EveCategory.objects.get_or_create(
        id=cat_id, defaults={"name": f"Category {cat_id}", "published": True}
    )
    EveGroup.objects.get_or_create(
        id=group_id,
        defaults={"name": name, "published": True, "eve_category": cat},
    )
for type_id, name, group_id in TYPES:
    EveType.objects.update_or_create(
        id=type_id,
        defaults={"name": name, "published": True, "eve_group_id": group_id},
    )

admin = User.objects.get(id=1)
program, _ = OnboardingProgram.objects.get_or_create(
    program_type=OnboardingProgramType.ORDERS,
    defaults={"version": uuid.uuid4()},
)
# The admin and the member persona have both read the orders onboarding,
# so either can claim.
for user in User.objects.filter(username__in=[admin.username, "MemberPilot"]):
    UserOnboardingAcknowledgment.objects.update_or_create(
        user=user,
        program=program,
        defaults={"acknowledged_version": program.version},
    )

main = EveCharacter.objects.get(character_id=123456)
location = EveLocation.objects.get(location_id=1234)
order = IndustryOrder.objects.create(
    needed_by=(timezone.now() + timedelta(days=21)).date(),
    contract_to=main.character_name,
    character=main,
    location=location,
    created_by=admin,
)
item = IndustryOrderItem.objects.create(
    order=order,
    eve_type_id=587,
    quantity=10,
    target_unit_price=Decimal("21500000"),
    fit_name="Fleet Tackle",
    fit_eft=EFT,
)
IndustryOrderItem.objects.create(
    order=order,
    eve_type_id=2873,
    quantity=30,
    target_unit_price=Decimal("1450000"),
)
assignment = IndustryOrderItemAssignment.objects.create(
    order_item=item,
    character=main,
    quantity=4,
    target_unit_price=Decimal("21500000"),
)
print(
    json.dumps(
        {
            "order_id": order.id,
            "item_id": item.id,
            "assignment_id": assignment.id,
            "eft": EFT,
        }
    )
)

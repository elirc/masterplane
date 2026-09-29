from plane.celery import get_beat_schedule_inventory


def test_beat_schedule_inventory_exposes_safe_job_fields():
    inventory = get_beat_schedule_inventory()

    assert inventory
    assert {"name", "task", "schedule"} <= set(inventory[0].keys())
    assert all("args" not in item and "kwargs" not in item for item in inventory)

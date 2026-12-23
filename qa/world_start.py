"""Shared first-run interaction for tests of gameplay after delivery."""


def unbox_if_needed(page, touch=False):
    """After the arrival flight, open the crate and leave optional assembly."""
    page.wait_for_function("!flight", polling=50)
    if not page.locator("#parcelOffer").is_visible():
        return
    # The hit target is projected on the first frame after landing.
    parcel = page.locator("#parcelOpen")
    parcel.tap() if touch else parcel.click()
    # Several probes advance the game manually, without animation frames.
    page.evaluate("__step(1000, 50)")
    leave = page.locator("#skipDelivery")
    leave.tap() if touch else leave.click()
    page.locator("#deliveryScene").wait_for(state="hidden")
    page.evaluate("__step(150, 50)")

"""Starting content for the website: announcement, hero, policy pages and FAQs. Only fills in what's missing."""

from django.core.management.base import BaseCommand

from apps.content.models import FAQ, Announcement, Banner, Page

DRAFT = "_Starting draft: edit this page under Website Content in the dashboard before launch._\n\n"

PAGES = [
    ("about", "About SamChael", "Hair, jewelry and leather pieces chosen for everyday confidence.", DRAFT + """## Our story

SamChael is a ladies' fashion house offering HD lace wigs, gold vermeil jewelry, watches and leather bags.

## What we stand for

- Pieces we'd wear ourselves, checked before they ship
- Honest descriptions and clear sizing
- Friendly help before and after you buy
"""),
    ("delivery", "Delivery & Pickup", "Delivery areas, fees, timings and store pickup.", DRAFT + """## Home delivery

Choose your delivery area at checkout to see the fee and estimated delivery time. You'll get an email when your order is on its way.

## Store pickup

Pickup is free. We'll email you a 6-digit pickup code when your order is ready. Bring it with you; whoever collects needs the code.

## Paying on delivery or pickup

If you choose cash on delivery or pay at pickup, please have the exact amount ready.
"""),
    ("returns", "Returns & Lace Hygiene Policy", "How to return or exchange an item.", DRAFT + """## Returns

You can return unworn items within **30 days** of delivery or pickup for a refund or exchange.

## Wigs

For hygiene reasons, wigs can only be returned if the lace is **uncut**, the wig hasn't been worn, styled or coloured, and it's in its original packaging with all tags.

## Jewelry, watches and bags

Return them unworn, with tags and packaging.

## How to start a return

Contact us with your order reference. Once we've checked the item, we'll refund you to your original payment method.
"""),
    ("sizing", "Wig & Ring Sizing Guide", "Find your cap size, wig length and ring size.", DRAFT + """## Wig cap sizes

Measure around your head along the hairline, above the ears and across the nape.

| Cap | Head circumference |
| --- | --- |
| Small | 21.5" (54.5 cm) |
| Medium | 22.5" (57 cm) |
| Large | 23.5" (60 cm) |

Most of our wigs come with an adjustable band.

## Wig length

Length is measured from the top of the cap to the ends, straightened. Curly and wavy textures look a little shorter.

## Ring sizes

| US size | Inside diameter |
| --- | --- |
| 5 | 15.7 mm |
| 6 | 16.5 mm |
| 7 | 17.3 mm |
| 8 | 18.2 mm |
| 9 | 19.0 mm |
"""),
    ("privacy", "Privacy Policy", "How we use and protect your information.", DRAFT + """## What we collect

Your name, contact details and delivery address when you order, and your email if you join our list.

## How we use it

To process and deliver orders, keep you updated about them, and, if you agreed, send you news and offers. Payments are handled by our payment provider; we never see or store card details.

## Your choices

You can unsubscribe from marketing emails at any time using the link in each email, or ask us to update or delete your details.
"""),
    ("terms", "Terms of Service", "The terms that apply when you shop with us.", DRAFT + """## Orders

Placing an order is an offer to buy. We confirm it when we accept it. Prices include tax as shown at checkout.

## Availability

If an item becomes unavailable after you order, we'll let you know and refund you.

## Contact

Questions about these terms? Contact us through the Contact page.
"""),
]

FAQS = [
    ("Orders", "How do I track my order?", "Use **Track Your Order** with the reference from your confirmation email and the email you ordered with."),
    ("Orders", "Can I change or cancel my order?", "Contact us as soon as possible with your order reference. We can change or cancel orders that haven't been prepared yet."),
    ("Delivery", "How much is delivery?", "It depends on your area. You'll see the fee for each area at checkout before you pay."),
    ("Delivery", "Can I collect my order?", "Yes. Choose **Store pickup** at checkout. We'll email you a pickup code when it's ready."),
    ("Payment", "How can I pay?", "Mobile Money and card through Paystack's secure page, or cash on delivery / at pickup where available."),
    ("Wigs", "Can I return a wig?", "Yes, within 30 days, if the lace is uncut and the wig is unworn. See our Returns policy."),
]


class Command(BaseCommand):
    help = "Add starting website content (only what doesn't exist yet)."

    def handle(self, *args, **options):
        if not Announcement.objects.exists():
            Announcement.objects.create(message="Free store pickup · 30-day returns on unworn pieces", link="/pages/delivery")
        if not Banner.objects.filter(placement=Banner.Placement.HERO).exists():
            Banner.objects.create(
                placement=Banner.Placement.HERO,
                eyebrow="New Season",
                title="Crafted Hair, Fine Gold & Structured Leather",
                subtitle="HD lace wigs, tarnish-free 18k gold vermeil jewelry, water-resistant watches and full-grain leather bags.",
                image_url="https://lh3.googleusercontent.com/aida/ALJJyrBg7CkMZUD1DrGNmGFZBKNGo53fx4CMuC8qYPLNsHvIbFLCz5Gc1LBN-Z_Fg6xq7EX9DbVwAivgCOTHMFvYDUw1m9YZcXPWc9Lalu2s5PoaE-d876SpX7xc1m5uOmw_TKj7mLSwz0eoKK6XqpUnRyezUUVFkcG7P9iildoT_zsuCeI62s0dv4sQUENI4O2IUziogJsUw0QA86Y64XLeS5_Vg2BLPgC5pHMZiGNynzNBz0EiUrxkDyCw",
                image_alt="Model wearing an HD lace body wave wig, gold hoops, layered chains and a leather tote",
                cta_label="Explore New Arrivals",
                cta_link="/collections/wigs",
                secondary_label="Shop the Look",
                secondary_link="/#bundles",
                stats=[
                    {"value": "180%–250%", "label": "HD lace density"},
                    {"value": "18k Vermeil", "label": "Waterproof finish"},
                    {"value": "30 Days", "label": "Easy returns"},
                ],
            )
        made = 0
        for i, (slug, title, summary, body) in enumerate(PAGES):
            _, created = Page.objects.get_or_create(slug=slug, defaults={"title": title, "summary": summary, "body": body, "position": i})
            made += created
        if not FAQ.objects.exists():
            FAQ.objects.bulk_create(FAQ(category=c, question=q, answer=a, position=i) for i, (c, q, a) in enumerate(FAQS))
        self.stdout.write(self.style.SUCCESS(f"Content ready ({made} new pages)."))

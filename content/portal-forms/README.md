# Blank ILE forms

PDFs in this folder are offered to every family on their dashboard
(Forms & documents → "Download blank form"). They're not private — they're blank.

To add one: put the PDF here and add an entry to `forms.json`:

```json
{ "id": "medical-consent", "title": "Medical Consent & Release", "description": "Signed by a parent or guardian", "file": "medical-consent.pdf", "required": true }
```

`id` must never change once families have uploaded against it. Staff can hide a
built-in form, or add extra forms, from Staff → Trip, forms & itinerary.

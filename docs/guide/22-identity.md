---
title: Names and contact details
summary: variables filled from the brand or the document
group: Customize
output: block
aliases: [variables, contact, person, email, phone, company]
---

`{{person}}`, `{{role}}`, `{{company}}`, `{{email}}`, `{{phone}}`, `{{website}}`, `{{linkedin}}`, `{{tagline}}` and `{{location}}` are replaced everywhere. Values come from the brand, then from `identity` in the document, which wins. When it names another person, nothing personal is kept from the brand. `{{phone|not given}}` sets what to write otherwise. Put phone numbers in quotes.

````markdown
---
identity:
  person: Jane Doe
  role: Architect
  company: Example Studio
  email: jane@example.com
  phone: "+44 20 7946 0000"
---

### {{person}}

{{role}}, {{company}}

- {{email}}
- {{phone}}
````

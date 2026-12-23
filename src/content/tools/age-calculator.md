---
title: "Age Calculator: How to Work Out Exact Age"
description: "Learn how an age calculator works, when exact ages matter, and the leap-year and month-length details that trip people up."
---

Age is one of those numbers that seems simple until you need it exactly. A form asks for your age in years and months. A school checks whether a child is old enough for a grade. A visa application wants your age on a specific date, not today. Counting on your fingers gets unreliable fast, especially when February is involved.

This calculator compares two dates and returns your age in completed years, months and days. It also shows totals — days lived, hours, weeks — and a countdown to your next birthday.

## How the calculation works

The method is the same one you would use on paper. Start with the later date and subtract the earlier one:

1. Subtract the birth day from the current day.
2. If the result is negative, borrow the number of days in the previous month and reduce the month count by one.
3. Subtract the birth month from the current month, borrowing 12 months from the year count if needed.
4. Subtract the birth year from the current year.

The borrowing is what makes the result "completed" years, months and days. Someone born on 31 January and checked on 1 March has lived one month and one day, not "one month and negative 30 days". Our calculator handles that automatically.

## When an exact age is useful

- **School and nursery admission.** Cut-off dates are usually strict: a child must have turned the required age by a specific date. Months matter as much as years.
- **Visa and passport forms.** Many ask for age on the application date, which may be weeks away from when you fill the form.
- **Medical and insurance paperwork.** Some screening and pricing rules change at exact age milestones.
- **Retirement and pension planning.** "Years until retirement" is easier to reason about than a birth year.
- **Just for fun.** Total days lived and the weekday you were born are genuinely interesting.

## Leap-year birthdays

If you were born on 29 February, a non-leap year has no matching date. The calculator treats the next birthday as 1 March, which is the convention used by most legal systems. Your calendar age still increments correctly because the year subtraction does not care about the missing day.

## Common mistakes

**Mixing up days and months.** Writing 3/4/1990 is 3 April in the UK and 4 March in the US. Use the date picker so the browser gives us an unambiguous value.

**Calculating age at the wrong date.** "Age today" and "age at application" can differ by a year. Change the "Calculate as of" field when a form asks for a future or past date.

**Expecting a fractional year to match months exactly.** Twelve equal months do not exist in the calendar. A year of age is 365 or 366 days, but months are 28 to 31 days, so 0.5 years is not always exactly six months of days.

**Forgetting time zones.** A date input has no time attached, so the result is calendar-based. That is what forms expect, but it means someone born late at night on the other side of the world may be a day off compared with a hospital record.

## Privacy note

Your date of birth is sensitive. This tool never sends it anywhere: the comparison happens in JavaScript on your device and the values disappear when you close the tab. There is no account, no history and no analytics event containing the date.

## Related tools

Dates often sit next to other numbers. Check a share or a discount with the [Percentage Calculator](/tools/percentage-calculator/), estimate a monthly loan payment with the [EMI Calculator](/tools/emi-calculator/), or count words before you copy a date into a form with the [Word & Character Counter](/tools/word-counter/).

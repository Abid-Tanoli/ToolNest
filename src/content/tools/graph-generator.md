---
title: "Graph Generator: How to Turn a List of Numbers Into a Chart"
description: "Learn how to choose the right chart type, prepare clean data, and download a graph that looks sharp in reports, slides and print."
---

A table of numbers is accurate but slow to read. A chart turns the same numbers into a shape your eye can compare in a second. The catch is that most chart tools want you to sign in, upload a spreadsheet, or fight a ribbon of menus before anything appears on screen.

This tool asks for the smallest possible input: one row per item, written as `Label, value`. Paste a column from a spreadsheet, type figures by hand, then choose bar, line, area or pie. The chart is redrawn as you type and downloads as a PNG or SVG.

## Choosing the right chart type

**Bar charts** compare separate categories: sales per month, visitors per country, marks per subject. Length is easy to judge, so bars work even when the values are close. Use them when the categories have no natural order.

**Line charts** show change over time. The line's direction carries meaning that a row of bars cannot. Keep the number of lines small — one is ideal, two is usually fine, five is a wall of spaghetti.

**Area charts** are line charts with the space underneath filled. They suit cumulative totals such as cumulative signups, but the fill also exaggerates small differences, so do not use them to compare two series precisely.

**Pie charts** show parts of a whole. They only work when the parts add up to something meaningful and there are few of them. Beyond five slices, readers cannot tell 9% from 11%, so use a bar chart instead.

## Preparing data that behaves

The parser reads the last comma, semicolon or tab on each line as the divider. That means labels may contain commas themselves: `Karachi, Pakistan, 16500000` becomes the label "Karachi, Pakistan" and the value 16,500,000.

Thousands separators are removed automatically, so `1,200,000` is read as one million two hundred thousand. Decimal points are kept. Percentage signs are ignored because a chart plots the number, not the unit.

Rows whose value is not a number are skipped without an error, which makes pasting a spreadsheet column with a header row safe. The row count under the textarea updates as you type, so you can confirm that all thirty rows were read.

## Making the result readable

A few habits improve any chart more than decoration does.

- **Start the value axis at zero for bars and areas.** Truncating the axis makes small differences look dramatic. This tool always includes zero when every value is positive.
- **Keep labels short.** Long category names are shortened and rotated automatically, but "Jan" reads faster than "January 2026".
- **Round the numbers.** A bar showing 1,284,932 is harder to compare with 1,203,441 than 1.28 million against 1.20 million. Format the data before charting if exact figures are not the point.
- **Use one message per chart.** If you find yourself explaining two trends in one caption, make two charts.

## Exporting for slides, documents and print

The PNG download renders at twice the on-screen size, which is enough for a typical slide deck or a report page. The SVG export is vector: it stays sharp at any size, keeps text editable in design software, and is the better choice for print.

Both formats use a plain system font so they open correctly on any computer, and both include the title you typed. Nothing is uploaded, so unpublished figures, salaries or student marks can be charted safely.

## When a chart is the wrong choice

Charts explain a comparison or a trend. They are poor at communicating an exact number, and they are worse than a table when the reader needs to look up one row. If the message is "revenue rose 12% in Q3", write that sentence and put the chart beside it as support.

## Related tools

Charts tell a story, numbers support it. Work out the percentage change with the [Percentage Calculator](/tools/percentage-calculator/), label the slide with the [Word & Character Counter](/tools/word-counter/), or convert axis values with the [Unit Converter](/tools/unit-converter/).

---
title: "Split a PDF: Extract Pages and Ranges Correctly"
description: "How to pull single pages or ranges out of a PDF, understand page numbering, and avoid the usual mistakes."
---

Splitting a PDF is the reverse of merging: instead of combining documents, you pull out the pages you need. Common uses include extracting one chapter from an ebook, sending only the relevant invoice pages to an accountant, or separating a scanned batch into individual documents.

This tool runs entirely in your browser, so confidential files never leave your device.

## How to split a PDF

1. Add one PDF (up to 50 MB).
2. Enter page ranges in the **Page ranges** field, for example `1-3,5,8-10`.
3. Click **Split PDF**. Each comma-separated group becomes its own PDF.
4. If there is more than one output, they arrive as a ZIP.

To create one file per page, click **Split every page** instead of typing ranges.

## Reading page ranges

A range is written as `start-end`, inclusive. A single number means one page.

| Input | Output |
| --- | --- |
| `3` | One PDF containing page 3 |
| `1-5` | One PDF containing pages 1 to 5 |
| `1-3,7` | Two PDFs: pages 1–3 and page 7 |
| `10-12,1-2` | Two PDFs in the order you wrote them |

The order of groups controls the order of the output files, not the page order inside a group. Descending ranges like `5-3` are rejected because they are ambiguous; write `3-5` instead.

## Page numbers vs printed page numbers

PDF pages are numbered from 1 by the file, but the printed numbers at the bottom of a report may start later because of a cover page or table of contents. If a document says "see page 12" and the cover is page 1 in the file, the printed page 12 is file page 13. Always check the file's page count shown under the filename before choosing ranges.

## What splitting preserves

Extracted pages keep their original size, text, images and vector graphics. Links that point within the same page usually survive; links to pages left behind may break. Form fields, annotations and bookmarks may be dropped or duplicated depending on the source. Digital signatures are invalidated, as with any edit.

## Common mistakes

- **Entering a range that exceeds the page count.** The tool tells you the valid range.
- **Using spaces inside ranges** such as `1 - 3` — these are accepted, but commas must still separate groups.
- **Expecting one PDF when you wrote several groups.** Each group is a separate file, packed in a ZIP.
- **Trying to split a password-protected file.** Remove the password first.
- **Assuming ZIP files open everywhere.** On phones, use a files app that can extract ZIPs.

## When to split rather than print

If you only need pages 4–6 of a 200-page report, splitting gives you a small file to email instead of a large one, and it avoids printing mistakes. For forms that must be filled and returned, extract only the relevant pages so the recipient is not searching through unrelated content.

## Privacy

Splitting uses pdf-lib inside your browser. Files are read into memory, processed and discarded; nothing is uploaded or logged. Financial documents, contracts and medical records can be handled without a third party seeing them.

## Related tools

After splitting, you may want to rebuild the file. Join parts with [Merge PDF](/tools/merge-pdf/), turn photos into pages with the [Image to PDF Converter](/tools/image-to-pdf/), or reduce scan size with the [Image Compressor](/tools/image-compressor/).

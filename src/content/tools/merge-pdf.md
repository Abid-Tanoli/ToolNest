---
title: "Merge PDF Files Without Uploading Them"
description: "Combine PDFs in the right order, keep quality intact, and avoid the common problems with merging scanned or protected documents."
---

Merging PDFs is one of the most common document tasks: combining a signed contract with its appendix, joining scanned receipts into one expense file, or assembling a portfolio from separate exports. Most online tools ask you to upload everything to a server first. This one does the work in your browser.

## How to merge PDFs

1. Add two or more PDF files by dropping them on the page or using the file picker.
2. Drag the cards, or use the arrow buttons, to set the order. The list order is the page order in the result.
3. Click **Merge PDFs**.
4. The combined file downloads automatically as `toolnest-merged.pdf`.

Each file can be up to 50 MB. The practical limit is your device's memory: a few hundred pages is usually fine on a modern phone, while thousands of pages may be slow.

Before you start, gather every file you need in one folder. Hunting for a missing signature page after merging means starting over, and reordering twenty files twice is tedious. Check the total page count too: if the result will be more than about 200 pages, close other browser tabs first so the browser has enough memory to assemble it.

## What merging does and does not change

Pages are copied from each source document into a new PDF. Text stays selectable, images keep their original resolution and page sizes are preserved, so a mix of A4 and Letter pages remains mixed. Nothing is recompressed, which means quality is not reduced — but the file size is roughly the sum of the inputs.

Some things do not survive a simple merge:

- **Bookmarks and outlines** from the source files are not carried over.
- **Form fields** keep their appearance but interactivity may be lost depending on the source.
- **Digital signatures** are invalidated when pages are combined. If a signature must remain valid, do not modify the document.
- **Metadata** such as author and title comes from the newly created file, not the originals.

## Ordering tips

Name your files with a numeric prefix (01-cover.pdf, 02-contract.pdf) before adding them, then confirm the order in the list. If you are assembling a report, check that page numbering in the source documents does not conflict. A merged PDF with three separate "Page 1" footers is confusing; either remove numbering first or add a cover sheet.

## Common problems

**"Password-protected" errors.** Encrypted PDFs cannot be read without the password. Open the file in a PDF reader, enter the password and save an unlocked copy, then merge that.

**"Could not be read" errors.** Some files with a .pdf extension are actually images or damaged downloads. Open the file to confirm it is a real PDF, then re-download it.

**The result is huge.** Merging does not compress. Run large scanned files through an image compressor or a PDF optimiser before merging, or accept the size.

**Blank pages.** Scanned PDFs sometimes include blank backs from duplex scanning. Remove those pages with a split tool before merging.

## Privacy

PDFs often contain contracts, ID documents and medical records. Here, parsing and merging happen locally with pdf-lib, and the files never leave your device. There is no upload, no storage and no account. Closing the tab clears everything.

## Related tools

Merging is one step in a paper workflow. Pull out single pages first with [Split PDF](/tools/split-pdf/), turn photos of documents into pages with the [Image to PDF Converter](/tools/image-to-pdf/), or shrink large scans with the [Image Compressor](/tools/image-compressor/).

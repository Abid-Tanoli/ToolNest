---
title: "How to Compress an Image to 100 KB for Online Forms"
description: "Most application forms reject photos over 100 KB or 200 KB. Here is how to shrink a JPG or PNG without making it blurry, right in your browser."
image: "/blog/compress-image-to-100kb.jpg"
date: 2026-12-10
tags: ["Image", "How to"]
relatedTools: ["image-compressor", "image-to-pdf", "merge-pdf"]
---

Job portals, exam forms, visa applications and university uploads all seem to share one rule: the photo must be under 100 KB, 200 KB or 500 KB. Phone cameras now produce 4 MB to 8 MB photos, so the original file is always rejected. The fix takes about a minute.

## Why the file is so big

A modern phone photo has three things you do not need for a form:

- **Resolution.** A 12 megapixel photo is 4000 pixels wide. A passport-size photo on a form is shown at around 300 pixels wide.
- **Metadata.** Each photo stores the camera model, date, time and often GPS coordinates. That data adds size you never see.
- **A loose compression setting.** Camera apps save at very high quality so you can edit the photo later.

Compression removes the extra bits and keeps the picture looking the same at normal viewing size.

## Steps

1. Open the [Image Compressor](/tools/image-compressor/).
2. Drop your photo into the box. The file stays on your device.
3. Pick a quality setting. Start at **70–80%**. For a form photo, 70 is usually plenty.
4. If the file is still over the limit, lower the maximum width. A width of 600 to 800 pixels is enough for most forms.
5. Download the result and check the size shown next to the file.

The compressor also removes EXIF data, including GPS location. That is a privacy win when you upload a photo to a site you do not fully trust.

## Tips for passport-style photos

- Keep the face sharp. If the form needs a clear face, stay at 75% quality or higher and lower the width instead.
- Do not convert a photo with text or a signature to a very low quality. Text turns fuzzy first.
- If the form asks for PNG and your result is JPG, check the form rules first. Many forms accept both.
- Keep one original, uncompressed copy of every photo you send. Re-compressing an already compressed file adds damage.

## When the form wants a PDF, not a photo

Some applications ask for one PDF file that holds the photo, your ID and your signature. The [Image to PDF Converter](/tools/image-to-pdf/) puts several images into a single A4 PDF in your browser. To keep each photo small first, run it through the [Image Compressor](/tools/image-compressor/) and then combine the results with [Merge PDF](/tools/merge-pdf/).

## Why compress in the browser

When you upload a photo to an online compressor, that photo goes to someone else's server. For an ID scan or a passport photo, that is personal data leaving your hands. This site's compressor uses the canvas on your own device, so there is no upload step, no account and no copy kept anywhere.

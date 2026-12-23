---
title: "Image Compression Without Uploading Your Photos"
description: "How browser-based image compression works, how to pick quality settings, and when WebP beats JPEG."
---

Large images are the most common reason a website feels slow. A photo straight from a phone can be 4–8 MB, while the same photo at web size needs 100–300 KB. Compression closes that gap, and doing it in the browser means your photos never leave your device.

This tool compresses JPG, PNG and WebP images using the Canvas API inside a Web Worker. You can process up to 20 files at once, compare before and after sizes, and download images individually or as a ZIP.

## What compression actually does

Two different things get called "compression":

**Lossy compression** throws away detail the eye is unlikely to notice. JPEG and WebP use it. Lower quality means smaller files and softer edges, especially around text and fine patterns.

**Lossless compression** reorganises data without discarding anything. PNG uses it. Files get smaller, but the savings are modest for photographs.

Resizing is the third lever. A 4000-pixel-wide photo displayed at 800 pixels is wasting bandwidth. Limiting the longest side to 1600–2000 px usually cuts more bytes than any quality setting.

## Choosing a quality setting

- **75–80** is the sweet spot for most web photos: hard to distinguish from the original at normal viewing size, often 60–80% smaller.
- **85–90** suits portfolios, product shots and anything where texture matters.
- **50–65** works for thumbnails, backgrounds and previews where detail is secondary.

Always compare the result at 100% zoom if the image contains text, logos or sharp edges. JPEG artefacts appear first around high-contrast boundaries.

## Which format?

**JPEG** is universally supported and excellent for photographs. It does not support transparency.

**PNG** is best for screenshots, logos and images with transparency. Lowering "quality" on a PNG usually converts it to a lossy format, so expect visible changes.

**WebP** is smaller than JPEG at similar quality and supports transparency. Every current browser supports it. For websites, WebP is usually the best default; keep JPEG as a fallback only for very old systems.

## Batch workflow

1. Add up to 20 images.
2. Set quality to 75 and a maximum dimension if the images are larger than you need.
3. Choose an output format — "Keep original" is safest, WebP saves the most.
4. Compress, then check the percentage saved on each file.
5. Download individually or grab the ZIP.

If a file comes out larger than the original, the source was already optimised or the format change was unfavourable. Keep the original in that case.

## Common mistakes

- **Compressing the same image repeatedly.** Each pass adds artefacts. Keep an original and compress once from it.
- **Setting quality to 40 and wondering why text is fuzzy.** Screenshots and documents need higher quality, or PNG.
- **Upscaling small images.** Compression cannot add detail; a 300 px image will not look sharp at 1200 px.
- **Ignoring dimensions.** A quality of 90 on a 6000 px photo is still a huge file.

## Privacy and metadata

Canvas re-encoding removes EXIF data, including GPS coordinates, camera model and timestamps. That is a privacy win when sharing photos publicly, but it also removes orientation data — our tool draws the image already rotated, so the result looks correct. Files are processed in your browser and are never uploaded, stored or logged.

## Related tools

A smaller image is easier to share or embed. Put photos into one document with the [Image to PDF Converter](/tools/image-to-pdf/), combine files with [Merge PDF](/tools/merge-pdf/), or link to the result from print using the [QR Code Generator](/tools/qr-code-generator/).

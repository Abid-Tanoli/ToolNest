---
title: "How to Make a QR Code That Scans Every Time"
description: "A practical guide to static QR codes: content types, sizing, colours, PNG vs SVG and the mistakes that stop codes from scanning."
---

QR codes went from novelty to utility. They sit on restaurant tables, shop windows, event badges and Wi-Fi cards. The technology is simple: a grid of black and white squares encodes text, and a phone camera decodes it. The hard part is making a code that scans reliably in the real world.

This generator creates static QR codes for a URL, plain text or a Wi-Fi network, with control over size and colours. Downloads are available as PNG for screens and SVG for print.

## What "static" means

A static QR code contains your content directly. Nothing points to our servers, and the code never expires. That is different from a "dynamic" QR code, where the code opens a short link that redirects to your destination. Dynamic codes let you change the target later and count scans, but they stop working if the provider shuts down or you stop paying. For menus, packaging and business cards, static is usually safer.

## Choosing the content

**URLs** are the most common. Use a short, clean link and test it on a phone before printing. Avoid links that require a login or that only work on the same Wi-Fi network.

**Plain text** suits serial numbers, instructions, contact notes or a short message. Keep it brief: more characters mean a denser grid, which is harder to scan from a distance.

**Wi-Fi** is the most useful option for guests. The code encodes the network name, password and security type so a phone can join with one tap. Check for a hidden network flag if your router does not broadcast the SSID.

## Size and distance

The practical rule is a 10:1 ratio: a code should be about one tenth of the intended scanning distance. A code scanned from 30 cm should be at least 3 cm wide; a poster read from 3 metres needs a code around 30 cm wide. Bigger is safer, but do not make the squares so large that the code loses its quiet zone.

Always leave a white margin around the code. Our generator includes a standard quiet zone, but a designer may crop it. Without that margin, many scanners fail.

## PNG or SVG?

- **PNG** is a fixed-pixel image. Use it for websites, emails, documents and social media. Choose 512 px or 1024 px for flexibility.
- **SVG** is vector, so it stays sharp at any size. Use it for print, signage, embroidery and anything a printer will scale.

For print, SVG is almost always the right answer. If the print shop insists on a raster file, export PNG at the largest size offered and place it at no more than its natural size.

## Contrast and colour

Dark code on a light background scans best. Inverted codes (light on dark) fail on some Android cameras. If you must use brand colours, keep strong contrast — navy on cream is fine; light grey on white is not. Avoid gradients, transparency and busy backgrounds behind the code.

## Common mistakes

- **Testing only on one phone.** Try both iOS and Android, and test in dim light.
- **Printing too small.** A 2 cm code on a flyer is optimistic.
- **Linking to a page that is not mobile-friendly.** Most scans happen on phones.
- **Using a URL shortener you do not control.** If it dies, the code dies.
- **Forgetting to update the destination.** A printed static code cannot be changed; treat the URL as permanent.

## Privacy

Content is encoded in your browser. We do not log which links you generate, and there is no account or scan tracking. If you need scan analytics, use a reputable dynamic provider and understand that its codes depend on that service staying online.

## Related tools

A QR code is only as safe as its destination. Protect the page behind it with the [Password Generator](/tools/password-generator/), shorten the wording of your poster with the [Word & Character Counter](/tools/word-counter/), or fix the label text with the [Case Converter](/tools/case-converter/).

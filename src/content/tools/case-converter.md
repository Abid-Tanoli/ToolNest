---
title: "Case Converter: When to Use Each Text Case"
description: "Convert text to uppercase, lowercase, title case, sentence case, camelCase, snake_case or kebab-case — and know which one a project expects."
---

Text case looks like a cosmetic detail until a style guide, a form validator or a compiler rejects your input. Headlines need title case in some publications and sentence case in others. Code needs camelCase in JavaScript and snake_case in Python. File names should avoid spaces entirely.

This converter switches text between seven common cases and keeps your line breaks intact.

## The cases and where they belong

**UPPERCASE** is for short labels, legal notices and acronyms. Long uppercase text is harder to read because all letters have the same height, so avoid it for paragraphs.

**lowercase** is useful for normalising data, email addresses and tags. It is rarely right for display text.

**Title Case** capitalises the main words in a heading. Most style guides keep short articles, conjunctions and prepositions lowercase unless they start or end the title: *The Art of War*, *A Room with a View*. Our converter follows that convention.

**Sentence case** capitalises only the first word and proper nouns. It is the default for UI labels, most modern editorial style and headings in many design systems. Converting to sentence case does not detect proper nouns, so check names afterwards.

**camelCase** joins words with no separators and capitalises each word after the first: `imageCompressor`. Standard for JavaScript and Java variables and functions.

**snake_case** uses underscores: `image_compressor`. Common in Python, Ruby, SQL column names and many APIs.

**kebab-case** uses hyphens: `image-compressor`. Used for CSS classes, URLs, HTML attributes and file names.

## Why case matters in code

Most languages treat identifiers as case-sensitive. `userName` and `username` are different variables. Converting a whole file to lowercase can break imports silently. Use case conversion on individual identifiers or on content, not on source code.

URLs are another trap. Many servers treat `/About` and `/about` as different paths, and changing the case of a slug can create a duplicate page or a 404. Pick kebab-case and stay consistent.

## Title case is not as simple as it looks

Different style guides disagree:

- **AP style** capitalises words of four letters or more.
- **Chicago** capitalises all principal words, including "with" and "from".
- **APA** uses title case for article titles but sentence case for references.

If you are writing for a publication, check its guide. For the web, sentence case is usually the safest and most readable choice, and it is easier to keep consistent across dozens of pages.

## Practical workflow

1. Paste the text.
2. Click the case you need.
3. Check names, acronyms and product names in the result — automatic conversion will lowercase them.
4. Copy the result or send it back to the input to apply another transformation.

Line breaks and spacing are preserved, so lists and addresses stay intact.

## Common mistakes

- **Title-casing an entire email.** It reads as shouting.
- **Lowercasing acronyms** such as "NASA" or "PDF" when converting to sentence case.
- **Using spaces in file names** when a URL needs hyphens.
- **Converting code identifiers indiscriminately**, which breaks references elsewhere.
- **Assuming title case rules are universal.** They are not.

## Privacy

Text stays in your browser. Nothing is uploaded, stored or used for training. That makes the tool safe for client copy, unpublished drafts and internal documents.

## Related tools

Fixed text still needs a final check. Count words and characters with the [Word & Character Counter](/tools/word-counter/), protect the account you are writing to with the [Password Generator](/tools/password-generator/), or share a link to the page with the [QR Code Generator](/tools/qr-code-generator/).

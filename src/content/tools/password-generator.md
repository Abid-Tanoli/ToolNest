---
title: "Strong Password Generator: Length Beats Cleverness"
description: "Why long random passwords beat complex short ones, how entropy is measured, and how to store what you generate."
---

Most password advice you have seen is slightly wrong. Replacing letters with symbols and adding an exclamation mark produces passwords that are hard for humans to remember and not much harder for computers to guess. What actually matters is length and unpredictability.

This generator creates random passwords with your chosen length and character sets, using the browser's cryptographically secure random number generator. Passwords are never transmitted.

## How randomness is measured

Password strength is usually expressed as **entropy in bits**. Each bit doubles the number of guesses an attacker needs. A password drawn from a pool of 94 characters with 16 characters has about 16 × log₂(94) ≈ 105 bits. That is far beyond brute force.

The practical implications:

- **Length is the biggest lever.** Going from 12 to 16 characters adds about 26 bits — 67 million times more combinations — with no extra effort for you.
- **A larger character pool helps**, but a 20-character lowercase password beats an 8-character mixed-case one by a wide margin.
- **Predictable patterns destroy entropy.** "Password2026!" is long but follows a template attackers try first.

## How to use the generator

1. Set the length. Use at least 16 for general accounts, 20+ for email and banking.
2. Choose character types. All four is a good default; symbols can break badly built systems.
3. Enable "exclude look-alike characters" if you will ever read the password aloud or type it from a printout.
4. Copy it straight into a password manager.

The strength bar reflects entropy, not a guess at whether the password "looks" strong. A short password with every symbol still scores weak, because it is.

## What to do with the password

- **Store it in a password manager.** Browser managers are fine; dedicated apps with end-to-end encryption are better for sharing across devices.
- **Never reuse it.** One breached site should not unlock your email.
- **Turn on two-factor authentication.** A password is one factor; a code or passkey is a second.
- **Change it only when needed.** Regular forced rotation leads to weaker, predictable passwords. Change on suspicion of compromise, not on a schedule.
- **Do not paste it into chat, notes or spreadsheets.** Those are the first places an attacker looks.

## Passphrases vs random strings

For accounts you must type by hand — a laptop login, a password manager master password — a passphrase of four or five random words is easier to remember and still strong. For everything else, a random string stored in a manager is better. The generator produces random strings; passphrases need a word list.

## Common mistakes

- **Making it just barely long enough.** 12 characters is the modern minimum, not a target.
- **Using personal information.** Names, birthdays and pet names are tried first, no matter how many symbols you add.
- **Sharing via email or chat.** Send it through the manager's sharing feature instead.
- **Saving it in the browser without a master password.** Convenient, but anyone with your unlocked device has it.
- **Reusing one "strong" password everywhere.** Strength does not survive a breach.

## Privacy

Generation happens locally with `crypto.getRandomValues`, the same API used for encryption keys. Nothing is logged, stored or sent to a server. If you refresh the page, the password is gone — copy it before you leave, or save it in your manager.

## Related tools

A strong password needs a safe way to reach your accounts. Share a login link with the [QR Code Generator](/tools/qr-code-generator/), clean up a written note with the [Case Converter](/tools/case-converter/), or check a recovery phrase length with the [Word & Character Counter](/tools/word-counter/).

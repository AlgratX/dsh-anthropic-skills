---
name: brand-guidelines
description: Applies the Harness brand colors and typography to any sort of artifact that may benefit from having Harness's look-and-feel. Use it when brand colors or style guidelines, visual formatting, or company design standards apply.
license: Complete terms in LICENSE.txt
---

# Harness Brand Styling

## Overview

To access the Harness brand identity and style resources, use this skill. The
values below are the same design tokens the Harness product ships, so an
artifact styled with them matches the application exactly.

**Keywords**: branding, corporate identity, visual identity, post-processing, styling, brand colors, typography, Harness brand, visual formatting, visual design

## Brand Guidelines

### Colors

Every value below is a real token from the product's design platform. Where a
pair is given, the first is light mode and the second is dark mode.

**Surfaces and text:**

- Text primary / brand ink: `#0B0B0C` — the mark itself is drawn in this ink
- Text primary (light mode): `rgb(15, 17, 21)` — `neutral-bluish-1000`
- Text secondary: `rgb(97, 102, 107)` — `neutral-bluish-700`
- Text tertiary: `rgb(151, 157, 166)` — `neutral-bluish-500`
- Background (light): `rgb(255, 255, 255)` — `neutral-bluish-00`
- Background (dark): `rgb(21, 21, 23)` — `neutral-bluish-950`
- Card fill: `rgb(250, 250, 250)` — `neutral-50`
- Border: `rgb(225, 229, 238)` — `neutral-bluish-200`

**Accent colors:**

- Primary accent: `rgb(65, 118, 230)` — `deepseek-500`, also the info-button fill
- Accent hover: `rgb(122, 170, 255)` — `deepseek-400`
- Success: `rgb(34, 197, 94)` — `green-500`
- Error: `rgb(239, 68, 68)` — `red-500`
- Warning / tools: `rgb(167, 139, 250)` — `violet-400`

The accent is a single blue. Do not cycle through orange, green, and blue the
way a multi-accent system would; reserve green, red, and violet for the states
named above.

### Typography

- **Body text**: the platform UI stack —
  `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif`
- **Brand / display**: `'Montserrat'` first, falling back to the body stack
- **Code**: `'SF Mono', 'JetBrains Mono', 'Fira Code', Consolas, 'Liberation Mono', Menlo, Courier, 'PingFang SC', 'Microsoft YaHei'`

Note: `Montserrat` is not installed everywhere. Keep the body stack behind it
so a missing font degrades to the product's own UI face rather than to a
generic serif.

### Radii and motion

- Radii: `4px` / `8px` / `12px` / `16px` / `20px`, panels `28px`
- Easing: `cubic-bezier(0.4, 0, 0.2, 1)`
- Durations: `0.1s` fast, `0.2s` base, `0.3s` slow

## Features

### Smart Font Application

- Applies Montserrat to display headings (24pt and larger)
- Applies the platform UI stack to body text
- Falls back to the UI stack when Montserrat is unavailable
- Preserves readability across all systems

### Text Styling

- Headings (24pt+): Montserrat, falling back to the UI stack
- Body text: platform UI stack
- Smart color selection based on background
- Preserves text hierarchy and formatting

### Shape and Accent Colors

- Non-text shapes use the primary accent
- Reserve green, red, and violet for success, error, and tool states
- Keeps the palette restrained rather than cycling through accents

## Technical Details

### Font Management

- Uses system-installed Montserrat when available
- Falls back to the platform UI stack, never to a bare `monospace` tail
  (Windows CJK text otherwise degrades to SimSun)
- No font installation required - works with existing system fonts

### Color Application

- Uses RGB color values for precise brand matching
- Applied via python-pptx's RGBColor class
- Maintains color fidelity across different systems

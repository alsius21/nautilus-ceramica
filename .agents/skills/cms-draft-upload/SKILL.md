---
name: cms-draft-upload
description: Organize ceramic source photos into Nautilus CMS gallery records, preserve verified piece identity, and save multilingual drafts through the CMS APIs.
---

# Nautilus CMS photo-to-gallery workflow

Use this skill when the user asks to organize workshop or Instagram photos into Nautilus Ceramica gallery records. It covers drafting and adding verified views to existing works; publishing is a separate action and is never implied.

## Project expectations

- Work in batches of **three works**, not three image files. Pause after a batch unless the user asks to continue through more batches.
- Check the current tracking document, presently [`docs/seguiment-obres-instagram-2026-12-10.md`](../../../docs/seguiment-obres-instagram-2026-12-10.md), and resume at its first unchecked source photo. Record source filenames, CMS IDs, photo order, verification status, unresolved identity questions, and the next filename after each completed batch.
- Treat any matching work already in the published gallery as present, even if the user published it since the tracking document was written. Do not create a duplicate. If the user authorizes adding a verified missing view to a published work, preserve that work's current status.
- Every new work needs a title, description, localized slug, and SEO meta description in Catalan, Spanish, and English. Every image needs a meaningful, image-specific alt in all three languages.
- Leave each new work as `draft`. Never publish, change status, or alter unrelated fields as part of this workflow.

## Identify and group photos

1. Inspect the source images at full size and compare them with existing draft and published gallery images before assigning them to a work.
2. Compare distinctive physical evidence: silhouette, rim and neck, foot, spout or handle, glaze pattern, and the shape and placement of individual marks. Similar color or function alone does not establish that two photos show the same piece.
3. Group multiple photos only when those details support the same physical object. Use the best overall view as cover and add other confirmed views after it.
4. Keep an uncertain photo unassigned and note what needs confirmation. Continue only with other clearly identified works in the batch.

## Identify oil cruets and vases

- Classify a vessel as an oil cruet only when it has a functional oil pourer. If it has no pourer, catalogue it as a vase even when its body resembles a cruet; use vase terminology in the title, localized slugs, description, SEO metadata, category, and image alt text.

## Use the CMS APIs

- Read drafts with `node tools/cms-agent-api.mjs drafts`. This agent API lists drafts only; it is not a complete list of published gallery work. Also inspect the current public gallery, or use the authenticated admin works API, before deciding a source piece is missing.
- Create and update draft metadata with `node tools/cms-agent-api.mjs create-work <json-file>` and `update-work <id> <json-file>`. The agent API enforces draft status and only updates existing drafts.
- For an existing work draft, run `node tools/cms-agent-api.mjs upload-media <id> <source-image>` for each image. The helper reads the existing `LLM_CMS_API_TOKEN` from the environment or ignored `.dev.vars`, prepares responsive images and uploads through the agent API. Add the returned `image` record and localized alt text to the draft with `update-work`. No personal cookie or additional service token is needed. Images in the media bucket are accessible to anyone who knows their URL, even while the work is a draft. The agent API cannot upload for or update published works; an authorized update to a published work still requires authenticated admin access and must preserve its status.
- Keep tokens, session cookies, and other credentials out of source files, command output, tracking documents, and chat. If an API call lacks the required authentication, stop at that boundary and request the missing access securely; do not silently switch to browser editing or invent another upload endpoint.

## Verify and record

- After each save, read the record back from the CMS and confirm the status, localized fields, ordered image list, and all three alt values for each image.
- Run the CMS SEO audit for Catalan, Spanish, and English. Resolve every error and warning before marking a new work complete. If the audit cannot be run with available API access, record that limitation instead of claiming it passed.
- Confirm the work appears in the gallery when published, or in the CMS draft list while still a draft. Confirm each media upload returned a usable R2 image record before saving its work.
- Update the tracking document only after these checks. Preserve the user's pending notes and advance the resume filename past only the source photos that were successfully assigned and saved.

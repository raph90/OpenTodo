## 1. Parsers

- [x] 1.1 Web parser: `sections` in the parse context, the `/name` token resolved against the target project, `sectionId` in the result, chips for a match and for none or several
- [x] 1.2 Server parser: the same token and result, shared vectors for both
- [x] 1.3 Suggestions: `/` lists the target project's sections, no Create entry

## 2. Quick add surfaces

- [x] 2.1 The surfaces pass the live sections; the typed section is written as `section_id` and wins over the row's section
- [x] 2.2 `ot add --natural` reads `/name` among the target project's sections; `--section` wins
- [x] 2.3 Tests, guide (`docs/quick-add.md`), changelog

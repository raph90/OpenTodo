package quickadd

import (
	"regexp"
	"strings"
)

// Section is one section a `/name` token may name (OpenSpec change
// quick-add-section): the caller lists the sections of the projects the line
// may land in. SectionRef in attributes.ts.
type Section struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	ProjectID string `json:"project_id"`
}

// sectionNameRE is the name part of a `/name` token: a letter, then anything
// but space, so `/2`, `/` and `and/or` never count.
var sectionNameRE = regexp.MustCompile(`^\p{L}\S*$`)

// sectionQuery is the folded name a `/name` token asks for, or "" when the token
// is not one.
func sectionQuery(token string) string {
	if !strings.HasPrefix(token, "/") {
		return ""
	}
	name := trimPunct(token[1:])
	if !sectionNameRE.MatchString(name) {
		return ""
	}
	return foldName(name)
}

// matchSection resolves the folded query among the sections of project: one
// whose folded name is the query, else the one whose name starts with it. Nil
// otherwise, also without a target project.
func matchSection(q, project string, sections []Section) *Section {
	if q == "" || project == "" {
		return nil
	}
	var exact, prefix []Section
	for _, s := range sections {
		if s.ProjectID != project || s.ID == "" {
			continue
		}
		name := foldName(s.Name)
		if name == q {
			exact = append(exact, s)
		}
		if strings.HasPrefix(name, q) {
			prefix = append(prefix, s)
		}
	}
	if len(exact) == 1 {
		return &exact[0]
	}
	if len(exact) == 0 && len(prefix) == 1 {
		return &prefix[0]
	}
	return nil
}

// resolveSection sets the section from the first `/name` that names a section
// of the target project: the line's #project, else Context.ProjectID. Read after
// the whole line, so `/garden #home` and `#home /garden` agree.
func (p *parser) resolveSection() {
	target := p.ctx.ProjectID
	if p.project.set {
		target = p.project.value
	}
	for _, c := range p.slashes {
		if s := matchSection(c.value, target, p.ctx.Sections); s != nil {
			p.section = found{s.ID, c.span, true}
			return
		}
	}
}

// slashTitleEnd counts a `/name` left as text (all but the first that names a
// section of the target project) as a title word, so a now word before it is
// not the last one.
func (p *parser) slashTitleEnd() {
	target := p.ctx.ProjectID
	if p.project.set {
		target = p.project.value
	}
	picked := false
	for k, c := range p.slashes {
		if !picked && matchSection(c.value, target, p.ctx.Sections) != nil {
			picked = true
			continue
		}
		p.titleEnd = max(p.titleEnd, p.slashesAt[k])
	}
}

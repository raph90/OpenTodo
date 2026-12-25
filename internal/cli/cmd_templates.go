package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
)

const templatesUsage = "ot templates [list | save TASK_ID | use ID | delete ID]"

func cmdTemplates(a *App, ctx context.Context, g *globalFlags, args []string) error {
	pos, err := a.parse(g, a.flagSet("templates", g), "templates", args)
	if err != nil {
		return a.helpOr("templates", err)
	}
	method, path := http.MethodGet, "/task_templates"
	var body map[string]string
	switch {
	case len(pos) == 0 || len(pos) == 1 && pos[0] == "list":
	case len(pos) == 2 && pos[0] == "save":
		method = http.MethodPost
		body = map[string]string{"task_id": pos[1]}
	case len(pos) == 2 && pos[0] == "use":
		method = http.MethodPost
		path += "/" + url.PathEscape(pos[1]) + "/use"
	case len(pos) == 2 && pos[0] == "delete":
		method = http.MethodDelete
		path += "/" + url.PathEscape(pos[1])
	default:
		return usageErr("usage: " + templatesUsage)
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	var payload any
	if body != nil {
		payload = body
	}
	data, _, err := c.do(ctx, method, path, payload, nil)
	if err != nil {
		return err
	}
	if a.dryRun() {
		return nil
	}
	if g.json {
		return a.printJSON(json.RawMessage(data))
	}
	var out struct {
		ID    string `json:"id"`
		Items []struct {
			ID   string `json:"id"`
			Text struct {
				Name string `json:"name"`
			} `json:"untrusted_text"`
		} `json:"task_templates"`
	}
	if err := json.Unmarshal(data, &out); err != nil {
		return err
	}
	if method == http.MethodGet {
		for _, item := range out.Items {
			fmt.Fprintf(a.Stdout, "%s\t%s\n", item.ID, item.Text.Name)
		}
	} else {
		fmt.Fprintln(a.Stdout, out.ID)
	}
	return nil
}

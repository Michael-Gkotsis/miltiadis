/* @ds-bundle: {"format":4,"namespace":"Tactical","components":[{"name":"Icon"},{"name":"Button"},{"name":"IconButton"},{"name":"SegmentedControl"},{"name":"Switch"},{"name":"Checkbox"},{"name":"RadioGroup"},{"name":"TextField"},{"name":"Slider"},{"name":"Chip"},{"name":"Callout"},{"name":"MapNotice"},{"name":"ExportBanner"},{"name":"Panel"},{"name":"SettingRow"},{"name":"Card"},{"name":"FloatingPanel"},{"name":"Dialog"},{"name":"Menu"},{"name":"Table"},{"name":"Meter"},{"name":"ProgressBar"},{"name":"EventLog"},{"name":"Legend"},{"name":"TopBar"},{"name":"StatusBar"},{"name":"TimeBar"},{"name":"MapControls"},{"name":"ToolRail"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  var useState = React.useState;
  var ICONS = __ICONS__;

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(" ");
  }

  function Icon(p) {
    var size = p.size || 16;
    return h("svg", {
      className: cx("tx-icon", p.className), width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: p.color || "currentColor", strokeWidth: p.strokeWidth || 1.8, strokeLinecap: "round", strokeLinejoin: "round",
      "aria-hidden": "true", dangerouslySetInnerHTML: { __html: ICONS[p.name] || "" }
    });
  }

  function Button(p) {
    var rest = Object.assign({}, p);
    ["variant", "size", "selected", "icon", "children", "className", "block"].forEach(function (k) { delete rest[k]; });
    return h("button", Object.assign({ type: "button" }, rest, {
      className: cx("tx-btn", "tx-btn--" + (p.variant || "default"), p.size === "sm" && "tx-btn--sm", p.block && "tx-btn--block", p.className),
      "aria-pressed": p.selected === undefined ? undefined : !!p.selected
    }), p.icon ? h(Icon, { name: p.icon, size: p.size === "sm" ? 12 : 14 }) : null, p.children);
  }

  function IconButton(p) {
    var rest = Object.assign({}, p);
    ["icon", "label", "selected", "size", "className"].forEach(function (k) { delete rest[k]; });
    return h("button", Object.assign({ type: "button" }, rest, {
      className: cx("tx-ib", p.selected && "is-on", p.className), "aria-label": p.label, title: p.label,
      "aria-pressed": p.selected === undefined ? undefined : !!p.selected
    }), h(Icon, { name: p.icon, size: p.size || 16 }));
  }

  function SegmentedControl(p) {
    var s = useState(p.defaultValue || p.options[0]);
    var value = p.value !== undefined ? p.value : s[0];
    return h("div", { className: cx("tx-seg", p.size === "sm" && "tx-seg--sm"), role: "radiogroup", "aria-label": p.label },
      p.options.map(function (o) {
        var on = o === value;
        return h("button", {
          key: o, type: "button", role: "radio", "aria-checked": on, className: cx("tx-seg__item", on && "is-on"),
          onClick: function () { s[1](o); if (p.onChange) p.onChange(o); }
        }, o);
      }));
  }

  function Switch(p) {
    var s = useState(!!p.defaultChecked);
    var on = p.checked !== undefined ? p.checked : s[0];
    return h("button", {
      type: "button", role: "switch", "aria-checked": on, "aria-label": p.label, className: cx("tx-switch", on && "is-on"),
      onClick: function () { s[1](!on); if (p.onChange) p.onChange(!on); }
    }, h("span", { className: "tx-switch__thumb" }));
  }

  function SettingRow(p) {
    return h("div", { className: "tx-row" },
      h("div", { className: "tx-row__text" }, h("div", { className: "tx-row__label" }, p.label), p.sub ? h("div", { className: "tx-row__sub" }, p.sub) : null),
      p.children);
  }

  function Checkbox(p) {
    return h("label", { className: "tx-check" }, h("input", { type: "checkbox", defaultChecked: p.defaultChecked, disabled: p.disabled }), h("span", null, p.children));
  }

  function RadioGroup(p) {
    return h("div", { role: "radiogroup", "aria-label": p.label, className: "tx-radios" }, p.options.map(function (o, i) {
      return h("label", { key: o.value || o, className: "tx-check" },
        h("input", { type: "radio", name: p.name, defaultChecked: (p.defaultValue || (p.options[0].value || p.options[0])) === (o.value || o) }),
        h("span", null, h("span", { className: "tx-check__label" }, o.label || o), o.sub ? h("span", { className: "tx-check__sub" }, o.sub) : null));
    }));
  }

  function TextField(p) {
    var Tag = p.multiline ? "textarea" : "input";
    var id = p.id || ("tf-" + String(p.label || "").replace(/\W+/g, "-").toLowerCase());
    return h("div", { className: cx("tx-field", p.size === "lg" && "tx-field--lg", p.invalid && "is-invalid") },
      p.label ? h("label", { htmlFor: id, className: "tx-field__label" }, p.label) : null,
      h("div", { className: "tx-field__row" },
        h(Tag, { id: id, className: cx("tx-input", p.mono && "is-mono", p.emphasis && "is-emphasis"), defaultValue: p.defaultValue, placeholder: p.placeholder, rows: p.rows || 2, "aria-invalid": p.invalid || undefined, inputMode: p.inputMode }),
        p.unit ? h("span", { className: "tx-field__unit" }, p.unit) : null),
      p.hint ? h("div", { className: cx("tx-field__hint", p.invalid && "is-error") }, p.hint) : null);
  }

  function Slider(p) {
    var s = useState(p.defaultValue == null ? 50 : p.defaultValue);
    return h("label", { className: "tx-slider" },
      h("span", { className: "tx-slider__top" }, h("span", null, p.label), h("span", { className: "tx-mono" }, p.format ? p.format(s[0]) : s[0])),
      h("input", { type: "range", min: p.min || 0, max: p.max || 100, step: p.step || 1, value: s[0], style: { "--fill": ((s[0] - (p.min || 0)) / ((p.max || 100) - (p.min || 0)) * 100) + "%" }, onChange: function (e) { s[1](+e.target.value); } }));
  }

  var CHIP_ICON = { warning: "warn", success: "check" };
  function Chip(p) {
    var icon = p.icon === undefined ? CHIP_ICON[p.tone] : p.icon;
    return h("span", { className: cx("tx-chip", "tx-chip--" + (p.tone || "neutral"), p.mono && "tx-mono") },
      icon ? h(Icon, { name: icon, size: 11 }) : null, p.children);
  }

  function Callout(p) {
    var tone = p.tone || "warning";
    return h("div", { role: "note", className: cx("tx-callout", "tx-callout--" + tone) },
      h(Icon, { name: tone === "info" ? "flag" : "warn", size: 16 }), h("div", null, p.title ? h("b", null, p.title, " ") : null, p.children));
  }

  function MapNotice(p) {
    return h("div", { role: "status", className: "tx-notice" }, h(Icon, { name: p.icon || "pause", size: 13 }), p.children);
  }

  function ExportBanner(p) {
    return h("div", { className: "tx-export-banner" }, p.children || "[BANNER TEXT] · EXERCISE · FICTIONAL DATA");
  }

  function Panel(p) {
    return h("aside", { className: cx("tx-panel", p.side === "right" && "tx-panel--right"), style: p.width ? { width: p.width } : null, "aria-label": p.title },
      p.sections ? p.sections.map(function (s, i) {
        return h(React.Fragment, { key: i }, h(PanelHeader, { title: s.title, actions: s.actions }), h("div", { className: "tx-panel__body" }, s.content));
      }) : [h(PanelHeader, { key: "h", title: p.title, actions: p.actions }), h("div", { key: "b", className: "tx-panel__body" }, p.children)]);
  }
  function PanelHeader(p) {
    return h("div", { className: "tx-ph" }, h("span", null, p.title), p.actions ? h("span", { className: "tx-ph__actions" }, p.actions) : null);
  }

  function Card(p) {
    return h("section", { className: "tx-card" },
      p.title ? h("div", { className: "tx-card__head" }, h("div", null, h("div", { className: "title" }, p.title), p.subtitle ? h("div", { className: "tx-card__sub" }, p.subtitle) : null), p.actions || null) : null,
      p.children);
  }

  function FloatingPanel(p) {
    return h("div", { className: cx("tx-float", p.className) }, p.children);
  }

  function Dialog(p) {
    return h("div", { role: "dialog", "aria-modal": "true", "aria-label": p.title, className: "tx-dialog", style: p.width ? { width: p.width } : null },
      h("div", { className: "tx-ph tx-dialog__head" }, h("span", null, p.title), h(IconButton, { icon: "x", label: "Close", size: 14, onClick: p.onClose })),
      h("div", { className: "tx-dialog__body" }, p.children),
      p.footer ? h("div", { className: "tx-dialog__foot" }, p.footer) : null);
  }

  function Menu(p) {
    var s = useState(p.defaultActive == null ? -1 : p.defaultActive);
    return h("div", { role: "menu", "aria-label": p.label, className: "tx-menu", style: p.width ? { width: p.width } : null },
      p.title ? h("div", { className: "tx-menu__title" }, p.title) : null,
      p.items.map(function (it, i) {
        return h("div", {
          key: it.label, role: "menuitem", tabIndex: -1, "aria-haspopup": it.submenu ? "menu" : undefined,
          className: cx("tx-menu__item", i === s[0] && "is-active"), onMouseEnter: function () { s[1](i); }, onClick: function () { s[1](i); }
        }, h("span", null, it.label), it.shortcut || it.submenu ? h("span", { className: "tx-menu__kbd" }, it.submenu ? h(Icon, { name: "chev", size: 12 }) : it.shortcut) : null);
      }),
      p.footer ? h("div", { className: "tx-menu__foot" }, p.footer) : null);
  }

  function Table(p) {
    return h("table", { className: "tx-table" },
      p.caption ? h("caption", { className: "tx-vh" }, p.caption) : null,
      h("thead", null, h("tr", null, p.columns.map(function (c) {
        return h("th", { key: c.key, scope: "col", className: cx(c.numeric && "is-num"), style: c.width ? { width: c.width } : null }, c.label);
      }))),
      h("tbody", null, p.rows.map(function (r, i) {
        return h("tr", { key: i, className: cx(i === p.selectedIndex && "is-selected"), "aria-selected": i === p.selectedIndex || undefined }, p.columns.map(function (c) {
          return h("td", { key: c.key, className: cx(c.numeric && "is-num tx-mono", c.muted && "is-muted") }, r[c.key]);
        }));
      })));
  }

  function Meter(p) {
    var pct = Math.max(0, Math.min(100, p.value));
    return h("div", { className: "tx-meter" },
      h("span", { className: "tx-meter__label" }, p.label),
      h("div", { className: "tx-meter__track", role: "meter", "aria-label": p.label, "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuetext": p.valueText },
        h("div", { className: cx("tx-meter__fill", "tone-" + (p.tone || "neutral")), style: { width: pct + "%" } })),
      h("span", { className: "tx-meter__value tx-mono" }, p.valueText || pct + "%"));
  }

  function ProgressBar(p) {
    var pct = Math.max(0, Math.min(100, p.value));
    return h("div", { className: "tx-progress" },
      h("div", { className: "tx-progress__track", role: "progressbar", "aria-label": p.label, "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuetext": p.valueText },
        h("div", { className: "tx-progress__fill", style: { width: pct + "%" } })),
      p.valueText ? h("div", { className: "tx-progress__text tx-mono" }, p.valueText) : null);
  }

  function EventLog(p) {
    return h("ol", { className: "tx-log", "aria-label": p.label || "Event log" }, p.events.map(function (e, i) {
      return h("li", { key: i, className: "tx-log__item" },
        h("span", { className: "tx-log__time tx-mono" }, e.time),
        h("span", { className: cx("tx-log__dot", "tone-" + (e.tone || "neutral")), "aria-hidden": "true" }),
        h("div", { className: "tx-log__text" }, h("span", { className: "tx-log__kind" }, e.kind, " · "), e.text));
    }));
  }

  function Legend(p) {
    return h("div", { className: "tx-legend tx-float" }, p.items.map(function (it) {
      return h("span", { key: it.label, className: "tx-legend__item" }, h("span", { className: cx("tx-legend__sw", "sw-" + (it.kind || "bar")), style: { "--sw": it.color } }), it.label);
    }));
  }

  var MODES = ["Terrain", "Analysis", "Forces", "Plan", "Troop leading", "Rehearse", "Simulate", "Review", "Analyse", "Library"];
  function TopBar(p) {
    var s = useState(p.active || "Terrain");
    var lang = useState("EN");
    return h("header", { className: "tx-topbar" },
      h("div", { className: "tx-topbar__id" },
        h("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "var(--accent)", "aria-hidden": "true" }, h("path", { d: "M2 7.75L7 3.75V16.25L2 20.25Z" }), h("path", { d: "M7 3.75L12 7.75V20.25L7 16.25Z", fillOpacity: 0.72 }), h("path", { d: "M12 7.75L17 3.75V16.25L12 20.25Z" }), h("path", { d: "M17 3.75L22 7.75V20.25L17 16.25Z", fillOpacity: 0.72 })),
        h("span", { className: "tx-topbar__name" }, p.product || "Miltiadis"), h("span", { className: "tx-topbar__sep" }, "/"), h("span", { className: "tx-topbar__ex" }, p.exercise || "Exercise IRON LANTERN")),
      h("nav", { className: "tx-tabs", "aria-label": "Modes" }, (p.modes || MODES).map(function (m) {
        return h("a", { key: m, href: "#", "aria-current": m === s[0] ? "page" : undefined, className: cx(m === s[0] && "is-on"), onClick: function (e) { e.preventDefault(); s[1](m); } }, m);
      })),
      h("div", { className: "tx-topbar__end" },
        h("div", { className: "tx-lang", role: "group", "aria-label": "Interface language" }, ["EN", "ΕΛ"].map(function (l) {
          return h("button", { key: l, type: "button", "aria-pressed": l === lang[0], className: cx(l === lang[0] && "is-on"), onClick: function () { lang[1](l); } }, l);
        })),
        h(IconButton, { icon: "undo", label: "Undo (Ctrl+Z)" }), h(IconButton, { icon: "redo", label: "Redo (Ctrl+Shift+Z)" }),
        h("span", { className: "tx-vsep" }),
        h("span", { className: "tx-saved", role: "status" }, h(Icon, { name: "check", size: 13, color: "var(--success)" }), p.saveState || "Saved"),
        h(Button, { icon: "export" }, "Export")));
  }

  function StatusBar(p) {
    var items = p.items || [
      { text: "MGRS 34T FL 48213 73562", mono: true, strong: true }, { text: "Elev 287 m", mono: true }, { text: "Slope 6°", mono: true },
      { text: "Scale 1:12 500" }, { text: "Offline · no network", icon: "lock" }, { text: "Fictional scenario and terrain", tone: "accent" }];
    var end = p.end || [{ text: "38 placeholder values in use", icon: "warn", tone: "accent" }, { text: "Terrain: DEM 1 m (imported) + public 30 m" }];
    function item(it, i) {
      return h("span", { key: i, className: cx("tx-sb__item", it.mono && "tx-mono", it.strong && "is-strong", it.tone === "accent" && "is-accent") }, it.icon ? h(Icon, { name: it.icon, size: 12 }) : null, it.text);
    }
    return h("footer", { className: "tx-statusbar" }, items.map(item), h("span", { className: "tx-grow" }), end.map(item));
  }

  var PHASES = [["I · Move to ORP", 0, .30, "phase-1"], ["II · Occupy SBF", .30, .46, "phase-2"], ["III · Assault", .46, .70, "phase-3"], ["IV · Consolidate", .70, 1, "phase-4"]];
  var TICKS = ["03:30", "03:48", "04:06", "04:24", "04:42", "05:00", "05:18", "05:36", "05:54", "06:12", "06:30"];
  function TimeBar(p) {
    var playing = useState(false);
    var cur = useState(p.cursor == null ? .456 : p.cursor);
    function seek(e) { var r = e.currentTarget.getBoundingClientRect(); cur[1](Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); }
    return h("div", { className: "tx-timebar" },
      h(IconButton, { icon: playing[0] ? "pause" : "play", label: playing[0] ? "Pause (Space)" : "Play (Space)", size: 15, onClick: function () { playing[1](!playing[0]); } }),
      h(IconButton, { icon: "step", label: "Step forward", size: 15 }),
      h("div", { className: "tx-timebar__clock" }, h("span", { className: "mono-time tx-strong" }, p.label || "H−00:08"), h("span", { className: "tx-timebar__sub" }, p.clock || "04:52 · D-day")),
      h("div", { className: "tx-timebar__track", onPointerDown: seek, role: "slider", "aria-label": "Time", "aria-valuenow": Math.round(cur[0] * 100), "aria-valuemin": 0, "aria-valuemax": 100, tabIndex: 0 },
        h("div", { className: "tx-timebar__phases" }, (p.phases || PHASES).map(function (ph) {
          return h("div", { key: ph[0], className: "tx-timebar__phase", style: { left: ph[1] * 100 + "%", width: (ph[2] - ph[1]) * 100 + "%", background: "var(--" + ph[3] + ")" } }, ph[0]);
        })),
        (p.decisionPoints || [[.41, "DP1"], [.58, "DP2"]]).map(function (d) { return h("div", { key: d[1], className: "tx-timebar__dp", style: { left: d[0] * 100 + "%" }, title: d[1] }); }),
        h("div", { className: "tx-timebar__ticks" }, TICKS.map(function (t, i) { return h("span", { key: t, className: "tx-mono", style: { left: i * 10 + "%" } }, t); })),
        h("div", { className: "tx-timebar__cursor", style: { left: cur[0] * 100 + "%" } })),
      h("span", { className: "label tx-timebar__mode" }, p.mode === "sim" ? "Sim time" : "Plan time"));
  }

  function MapControls(p) {
    var tilt = useState(!!p.tilt);
    return h("div", { className: "tx-mapctl" },
      h("div", { className: "tx-float tx-stack" }, h(IconButton, { icon: "plus", label: "Zoom in" }), h(IconButton, { icon: "minus", label: "Zoom out" })),
      h("div", { className: "tx-float tx-stack" }, h(IconButton, { icon: "compass", label: "Reset north, drag to rotate" }), h(IconButton, { icon: "tilt", label: "Tilt to see relief", selected: tilt[0], onClick: function () { tilt[1](!tilt[0]); } })));
  }

  function ToolRail(p) {
    var tools = p.tools || [["select", "Select"], ["ruler", "Measure distance"], ["bearing", "Bearing"], ["area", "Measure area"], ["profile", "Terrain profile"], ["rings", "Range rings"], ["viewshed", "Line of sight"]];
    var s = useState(p.active || tools[0][0]);
    return h("div", { className: "tx-float tx-rail", role: "toolbar", "aria-orientation": "vertical", "aria-label": p.label || "Map tools" }, tools.map(function (t) {
      return h(IconButton, { key: t[0], icon: t[0], label: t[1], size: 17, selected: t[0] === s[0], onClick: function () { s[1](t[0]); } });
    }));
  }

  var api = { Icon: Icon, Button: Button, IconButton: IconButton, SegmentedControl: SegmentedControl, Switch: Switch, Checkbox: Checkbox, RadioGroup: RadioGroup, TextField: TextField, Slider: Slider, Chip: Chip, Callout: Callout, MapNotice: MapNotice, ExportBanner: ExportBanner, Panel: Panel, SettingRow: SettingRow, Card: Card, FloatingPanel: FloatingPanel, Dialog: Dialog, Menu: Menu, Table: Table, Meter: Meter, ProgressBar: ProgressBar, EventLog: EventLog, Legend: Legend, TopBar: TopBar, StatusBar: StatusBar, TimeBar: TimeBar, MapControls: MapControls, ToolRail: ToolRail, ICON_NAMES: Object.keys(ICONS) };
  window.Tactical = Object.assign(window.Tactical || {}, api);
})();

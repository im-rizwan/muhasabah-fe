/* @ds-bundle: {"format":4,"namespace":"Muhasabah","components":[{"name":"Icon"},{"name":"Button"},{"name":"IconButton"},{"name":"Chip"},{"name":"SegmentedControl"},{"name":"Switch"},{"name":"TextField"},{"name":"ReflectionField"},{"name":"Card"},{"name":"StatCard"},{"name":"ProgressArc"},{"name":"PrayerLog"},{"name":"RhythmCalendar"},{"name":"ReturnBanner"},{"name":"AyahCard"},{"name":"ListGroup"},{"name":"ListRow"},{"name":"MemberSwitcher"},{"name":"EmptyState"},{"name":"Toast"},{"name":"Sheet"},{"name":"TabBar"},{"name":"SideNav"},{"name":"Motif"},{"name":"DayArc"},{"name":"Loader"},{"name":"Skeleton"},{"name":"PasswordField"},{"name":"Notice"},{"name":"OTPInput"},{"name":"SelectField"},{"name":"RadioGroup"},{"name":"SectionTabs"},{"name":"Stepper"},{"name":"Rating"},{"name":"DayStrip"},{"name":"QuickLog"},{"name":"BarList"},{"name":"Avatar"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  var useState = React.useState;
  var ICONS = {"today": "M4 18h16 M7 18a5 5 0 0 1 10 0 M12 6V4 M5.6 9.6 4.2 8.2 M18.4 9.6l1.4-1.4 M7 21h10", "salah": "M5 21V11a7 7 0 0 1 14 0v10 M3 21h18 M9 21v-7a3 3 0 0 1 6 0v7", "quran": "M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z M12 6.5v13", "journal": "M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6z M6 3v18 M10 8h5 M10 12h5", "learn": "M12 3v2 M9 5h6 M7.5 8h9l-1.2 9.5h-6.6z M12 11v3 M10 20.5h4", "health": "M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z", "intention": "M12 21v-8 M12 13c0-4-3-6.5-7-6.5 0 4 3 6.5 7 6.5z M12 11c0-3 2.2-5.5 6.5-5.5 0 3-2.2 5.5-6.5 5.5z", "rhythm": "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M8.5 9h.01 M12 9h.01 M15.5 9h.01 M8.5 12.5h.01 M12 12.5h.01 M8.5 16h.01", "family": "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18 14.3c1.8.9 3 2.8 3 5.7", "settings": "M4 7h9 M17 7h3 M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M4 17h3 M11 17h9 M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "moon": "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z", "bell": "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z M10 20.5a2 2 0 0 0 4 0", "lock": "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3", "edit": "M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z M13.5 6.5l4 4", "plus": "M12 5v14 M5 12h14", "minus": "M5 12h14", "check": "M5 12.5l4.5 4.5L19 7.5", "close": "M6 6l12 12 M18 6 6 18", "chevron-right": "M9.5 6l6 6-6 6", "chevron-left": "M14.5 6l-6 6 6 6", "more": "M6 12h.01 M12 12h.01 M18 12h.01", "clock": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5V12l3 2", "eye": "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "eye-off": "M4 4l16 16 M9.9 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7 M6.3 7.6A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.3-1 M10 10a3 3 0 0 0 4 4", "alert": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5v5.5 M12 16.5h.01", "dhikr": "M13.3 4.5a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0 M17.1 8.3a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0 M17.1 13.7a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0 M4.1 13.7a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0 M4.1 8.3a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0 M7.9 4.5a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0 M12 18v3.5 M10.5 21.5h3", "fasting": "M15.5 3.5A7 7 0 1 0 20 14.5a5.5 5.5 0 0 1-4.5-11z M3.5 20.5h17", "charity": "M12 10s-3.2-1.9-3.2-4.2A1.7 1.7 0 0 1 12 4.9a1.7 1.7 0 0 1 3.2.9C15.2 8.1 12 10 12 10z M3 14.5h3l3.5 1.8h3.8a1.4 1.4 0 0 1 0 2.8H9 M13.5 19l5-2.4a1.4 1.4 0 0 1 1.6 2.3L15.5 22H3", "fitness": "M3 12.5h4l2.2-5.5 4.3 11 2.2-5.5H21", "sleep": "M17.5 15.5A7.5 7.5 0 1 1 8.5 5a6 6 0 0 0 9 10.5z M15 3.5h4l-4 4h4", "tasks": "M10 6.5h10 M10 12h10 M10 17.5h10 M4 6.5l1.3 1.3L7.8 5.3 M4 12l1.3 1.3 2.5-2.5 M5 17.5h.01", "chevron-down": "M6 9.5l6 6 6-6", "location": "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "search": "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4", "phone": "M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3z M10.5 18h3", "laptop": "M5.5 6.5A1.5 1.5 0 0 1 7 5h10a1.5 1.5 0 0 1 1.5 1.5V15h-13z M5.5 15 3.5 18.5h17l-2-3.5", "mail": "M4.5 5.5h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z M4 7l8 6 8-6", "globe": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9 M12 3C9.5 5.5 8.2 8.5 8.2 12s1.3 6.5 3.8 9"};

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(' ');
  }
  function omit(obj, keys) {
    var o = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) o[k] = obj[k];
    return o;
  }
  function useControllable(value, defaultValue, onChange) {
    var s = useState(defaultValue);
    var controlled = value !== undefined;
    var current = controlled ? value : s[0];
    function set(v) { if (!controlled) s[1](v); if (onChange) onChange(v); }
    return [current, set];
  }

  /* ---------- Icon ---------- */
  function Icon(p) {
    var size = p.size || 24;
    var d = ICONS[p.name] || ICONS.more;
    var a11y = p.label ? { role: 'img', 'aria-label': p.label } : { 'aria-hidden': 'true', focusable: 'false' };
    return h('svg', Object.assign({
      className: cx('mh-icon', p.className), width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round'
    }, a11y), h('path', { d: d }));
  }

  /* ---------- Button ---------- */
  function Button(p) {
    var variant = p.variant || 'secondary', size = p.size || 'md';
    var rest = omit(p, ['variant', 'size', 'icon', 'loading', 'block', 'children', 'className']);
    return h('button', Object.assign({ type: 'button' }, rest, {
      className: cx('mh-btn', 'mh-btn--' + variant, 'mh-btn--' + size, p.block && 'mh-btn--block', p.loading && 'is-loading', p.className),
      'aria-busy': p.loading ? 'true' : undefined,
      disabled: p.disabled || p.loading
    }),
      p.loading ? h('span', { className: 'mh-spinner', 'aria-hidden': 'true' }) : (p.icon ? h(Icon, { name: p.icon, size: 20 }) : null),
      h('span', null, p.children));
  }

  function IconButton(p) {
    var rest = omit(p, ['icon', 'label', 'variant', 'className']);
    return h('button', Object.assign({ type: 'button' }, rest, {
      className: cx('mh-iconbtn', 'mh-iconbtn--' + (p.variant || 'quiet'), p.className), 'aria-label': p.label, title: p.label
    }), h(Icon, { name: p.icon }));
  }

  /* ---------- Chip ---------- */
  function Chip(p) {
    var st = useControllable(p.selected, !!p.defaultSelected, p.onChange);
    return h('button', {
      type: 'button', className: cx('mh-chip', st[0] && 'is-selected'), 'aria-pressed': st[0] ? 'true' : 'false',
      disabled: p.disabled, onClick: function () { st[1](!st[0]); }
    }, st[0] ? h(Icon, { name: 'check', size: 18 }) : (p.icon ? h(Icon, { name: p.icon, size: 18 }) : null), h('span', null, p.children));
  }

  /* ---------- SegmentedControl ---------- */
  function SegmentedControl(p) {
    var opts = p.options || [];
    var st = useControllable(p.value, p.defaultValue !== undefined ? p.defaultValue : (opts[0] && opts[0].value), p.onChange);
    return h('div', { className: cx('mh-seg', p.block && 'mh-seg--block'), role: 'radiogroup', 'aria-label': p.label },
      opts.map(function (o) {
        var on = o.value === st[0];
        return h('button', { key: o.value, type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false',
          className: cx('mh-seg__opt', on && 'is-on'), onClick: function () { st[1](o.value); } }, o.label);
      }));
  }

  /* ---------- Switch ---------- */
  function Switch(p) {
    var st = useControllable(p.checked, !!p.defaultChecked, p.onChange);
    var platform = p.platform || 'ios';
    return h('label', { className: cx('mh-switchrow', p.disabled && 'is-disabled') },
      h('span', { className: 'mh-switchrow__text' },
        h('span', { className: 'mh-switchrow__label' }, p.label),
        p.description ? h('span', { className: 'mh-switchrow__desc' }, p.description) : null),
      h('button', { type: 'button', role: 'switch', 'aria-checked': st[0] ? 'true' : 'false', disabled: p.disabled,
        className: cx('mh-switch', 'mh-switch--' + platform, st[0] && 'is-on'), onClick: function () { st[1](!st[0]); } },
        h('span', { className: 'mh-switch__thumb' }, platform === 'android' && st[0] ? h(Icon, { name: 'check', size: 16 }) : null)));
  }

  /* ---------- TextField ---------- */
  var uid = 0;
  function useId(prefix) { var s = useState(function () { uid += 1; return prefix + uid; }); return s[0]; }
  function TextField(p) {
    var autoId = useId('mh-tf-'); var id = p.id || autoId;
    var rest = omit(p, ['label', 'helper', 'error', 'id', 'className', 'multiline']);
    var describedBy = (p.error || p.helper) ? id + '-help' : undefined;
    return h('div', { className: cx('mh-field', p.error && 'has-error', p.className) },
      h('label', { className: 'mh-field__label', htmlFor: id }, p.label),
      h(p.multiline ? 'textarea' : 'input', Object.assign({ id: id, className: 'mh-field__input', 'aria-invalid': p.error ? 'true' : undefined, 'aria-describedby': describedBy, rows: p.multiline ? 3 : undefined }, rest)),
      (p.error || p.helper) ? h('p', { id: id + '-help', className: 'mh-field__help' }, p.error || p.helper) : null);
  }

  /* ---------- ReflectionField ---------- */
  function ReflectionField(p) {
    var id = useId('mh-rf-');
    var rest = omit(p, ['prompt', 'hint', 'privacyNote', 'status', 'className']);
    return h('div', { className: cx('mh-reflect', p.className) },
      h('label', { className: 'mh-reflect__prompt', htmlFor: id }, p.prompt),
      p.hint ? h('p', { className: 'mh-reflect__hint' }, p.hint) : null,
      h('textarea', Object.assign({ id: id, className: 'mh-reflect__input', rows: 5 }, rest)),
      h('p', { className: 'mh-reflect__foot' }, h(Icon, { name: 'lock', size: 16 }), h('span', null, p.privacyNote || 'Only you can see this.'), p.status ? h('span', { className: 'mh-reflect__status', role: 'status' }, p.status) : null));
  }

  /* ---------- Card ---------- */
  function Card(p) {
    var tone = p.tone || 'default';
    return h(p.as || 'section', { className: cx('mh-card', 'mh-card--' + tone, p.className) },
      (p.title || p.overline || p.action) ? h('header', { className: 'mh-card__head' },
        h('div', null,
          p.overline ? h('p', { className: 'mh-card__overline' }, p.overline) : null,
          p.title ? h('h3', { className: 'mh-card__title' }, p.title) : null),
        p.action || null) : null,
      p.children);
  }

  /* ---------- StatCard ---------- */
  function StatCard(p) {
    return h('section', { className: 'mh-card mh-card--default mh-stat' },
      h('div', { className: 'mh-stat__top' },
        h('p', { className: 'mh-stat__value' }, p.value),
        p.note ? h('span', { className: 'mh-stat__note' }, p.note) : null),
      h('p', { className: 'mh-stat__label' }, p.label),
      p.detail ? h('div', { className: 'mh-stat__detail' }, p.detail) : null);
  }

  /* ---------- ProgressArc ---------- */
  function ProgressArc(p) {
    var max = p.max || 1, v = Math.max(0, Math.min(p.value || 0, max));
    var r = 52, len = Math.PI * r, frac = v / max;
    var d = 'M 12 64 A 52 52 0 0 1 116 64';
    return h('figure', { className: 'mh-arc', role: 'img', 'aria-label': p.ariaLabel || (p.label + ': ' + (p.center || (v + ' of ' + max))) },
      h('svg', { viewBox: '0 0 128 72', width: 168, height: 94, 'aria-hidden': 'true' },
        h('path', { d: d, className: 'mh-arc__track' }),
        h('path', { d: d, className: 'mh-arc__fill', style: { strokeDasharray: (len * frac) + ' ' + len } })),
      h('div', { className: 'mh-arc__center' },
        p.caption ? h('span', { className: 'mh-arc__caption' }, p.caption) : null,
        h('span', { className: 'mh-arc__value' }, p.center || (v + '/' + max))),
      p.label ? h('figcaption', { className: 'mh-arc__label' }, p.label) : null);
  }

  /* ---------- PrayerLog ---------- */
  var STATUS = {
    prayed: { text: 'Prayed', icon: 'check' },
    later: { text: 'Prayed later', icon: 'clock' },
    missed: { text: 'Not prayed · make up when you can', icon: null },
    open: { text: 'Log when ready', icon: null },
    upcoming: { text: 'Upcoming', icon: null }
  };
  function PrayerLog(p) {
    var init = (p.prayers || []).map(function (x) { return x.status; });
    var s = useState(init);
    var statuses = s[0];
    function cycle(i) {
      var order = ['open', 'prayed', 'later', 'missed'];
      var cur = statuses[i]; if (cur === 'upcoming') return;
      var next = order[(order.indexOf(cur) + 1) % order.length];
      var copy = statuses.slice(); copy[i] = next; s[1](copy);
      if (p.onChange) p.onChange(i, next);
    }
    return h('ul', { className: 'mh-prayers', 'aria-label': p.label || 'Salah today' },
      (p.prayers || []).map(function (pr, i) {
        var st = statuses[i], meta = STATUS[st] || STATUS.open;
        return h('li', { key: pr.name, className: cx('mh-prayer', 'is-' + st) },
          h('button', { type: 'button', className: 'mh-prayer__mark', disabled: st === 'upcoming',
            'aria-label': pr.name + ': ' + meta.text + (st === 'upcoming' ? '' : '. Change'), onClick: function () { cycle(i); } },
            meta.icon ? h(Icon, { name: meta.icon, size: 20 }) : null),
          h('div', { className: 'mh-prayer__text' },
            h('span', { className: 'mh-prayer__name' }, pr.name,
              pr.arabic ? h('span', { className: 'mh-prayer__ar', lang: 'ar', dir: 'rtl' }, pr.arabic) : null),
            h('span', { className: 'mh-prayer__status' }, meta.text)),
          h('span', { className: 'mh-prayer__time' }, pr.time));
      }));
  }

  /* ---------- RhythmCalendar ---------- */
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var LEVEL_TEXT = ['nothing logged', 'a light day', 'a steady day', 'a full day', 'a deeply present day'];
  function RhythmCalendar(p) {
    var levels = p.levels || [];
    var weeks = Math.ceil(levels.length / 7);
    var kids = DAYS.map(function (x) { return h('span', { key: 'd' + x, className: 'mh-rhythm__day', 'aria-hidden': 'true' }, x); });
    for (var i = 0; i < weeks * 7; i++) {
      var lv = levels[i], future = lv === null || lv === undefined;
      kids.push(h('span', { key: i, role: 'img', className: cx('mh-rhythm__cell', 'lv-' + (future ? 0 : lv), future && 'is-future'),
        title: future ? 'Ahead' : LEVEL_TEXT[lv], 'aria-label': (p.dayLabel ? p.dayLabel(i) : 'Day ' + (i + 1)) + ': ' + (future ? 'ahead' : LEVEL_TEXT[lv]) }));
    }
    return h('section', { className: 'mh-card mh-card--default mh-rhythm' },
      h('header', { className: 'mh-card__head' },
        h('div', null,
          p.overline ? h('p', { className: 'mh-card__overline' }, p.overline) : null,
          h('h3', { className: 'mh-card__title' }, p.title)),
        p.action || null),
      h('div', { className: 'mh-rhythm__grid', role: 'group', 'aria-label': p.title,
        style: { gridTemplateColumns: 'auto repeat(' + weeks + ', minmax(10px, 1fr))' } }, kids),
      h('footer', { className: 'mh-rhythm__foot' },
        h('span', { className: 'mh-rhythm__summary' }, p.summary),
        h('span', { className: 'mh-rhythm__legend', 'aria-hidden': 'true' }, 'Quiet',
          [0, 1, 2, 3, 4].map(function (l) { return h('span', { key: l, className: 'mh-rhythm__cell lv-' + l }); }), 'Present')));
  }

  /* ---------- ReturnBanner ---------- */
  function ReturnBanner(p) {
    var tone = p.tone || 'return';
    return h('aside', { className: cx('mh-banner', 'mh-banner--' + tone), role: 'status' },
      h('span', { className: 'mh-banner__icon' }, h(Icon, { name: p.icon || (tone === 'sacred' ? 'moon' : 'intention') })),
      h('div', { className: 'mh-banner__text' },
        h('p', { className: 'mh-banner__title' }, p.title),
        p.children ? h('p', { className: 'mh-banner__body' }, p.children) : null,
        p.action ? h('div', { className: 'mh-banner__action' }, p.action) : (p.actionLabel ? h('div', { className: 'mh-banner__action' }, h(Button, { variant: tone === 'return' ? 'primary' : 'secondary', size: 'sm', onClick: p.onAction }, p.actionLabel)) : null)),
      p.onDismiss ? h(IconButton, { icon: 'close', label: 'Dismiss', onClick: p.onDismiss }) : null);
  }

  /* ---------- AyahCard ---------- */
  function AyahCard(p) {
    return h('figure', { className: 'mh-ayah' },
      h('p', { className: 'mh-ayah__arabic', lang: 'ar', dir: 'rtl' }, p.arabic),
      h('blockquote', { className: 'mh-ayah__translation' }, p.translation),
      h('figcaption', { className: 'mh-ayah__ref' }, p.reference, p.translator ? h('span', null, ' · ' + p.translator) : null));
  }

  /* ---------- ListGroup / ListRow ---------- */
  function ListGroup(p) {
    return h('section', { className: 'mh-list' },
      p.title ? h('h4', { className: 'mh-list__title' }, p.title) : null,
      h('ul', { className: 'mh-list__rows' }, p.children),
      p.footer ? h('p', { className: 'mh-list__foot' }, p.footer) : null);
  }
  function ListRow(p) {
    var inner = [
      p.icon ? h('span', { key: 'i', className: 'mh-row__icon' }, h(Icon, { name: p.icon, size: 20 })) : null,
      h('span', { key: 't', className: 'mh-row__text' },
        h('span', { className: 'mh-row__title' }, p.title),
        p.subtitle ? h('span', { className: 'mh-row__sub' }, p.subtitle) : null),
      p.value ? h('span', { key: 'v', className: 'mh-row__value' }, p.value) : null,
      p.trailing ? h('span', { key: 'x', className: 'mh-row__trail' }, p.trailing) : null,
      p.onClick || p.chevron ? h('span', { key: 'c', className: 'mh-row__chev' }, h(Icon, { name: 'chevron-right', size: 20 })) : null
    ];
    return h('li', { className: cx('mh-row', p.tone === 'danger' && 'mh-row--danger') }, p.onClick || p.chevron
      ? h('button', { type: 'button', className: 'mh-row__btn', onClick: p.onClick }, inner)
      : h('div', { className: 'mh-row__btn is-static' }, inner));
  }

  /* ---------- Avatar / MemberSwitcher ---------- */
  function initials(n) { return (n || '?').split(/\s+/).map(function (x) { return x[0]; }).join('').slice(0, 2).toUpperCase(); }
  function MemberSwitcher(p) {
    var members = p.members || [];
    var st = useControllable(p.value, p.defaultValue || (members[0] && members[0].id), p.onChange);
    return h('div', { className: 'mh-members', role: 'radiogroup', 'aria-label': p.label || 'Whose space' },
      members.map(function (m) {
        var on = m.id === st[0];
        return h('button', { key: m.id, type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false',
          className: cx('mh-member', on && 'is-on'), onClick: function () { st[1](m.id); } },
          h('span', { className: cx('mh-avatar', 'mh-avatar--' + (m.tone || 'teal')), 'aria-hidden': 'true' }, initials(m.name)),
          h('span', { className: 'mh-member__name' }, m.name),
          m.role ? h('span', { className: 'mh-member__role' }, m.role) : null);
      }));
  }

  /* ---------- EmptyState ---------- */
  function EmptyState(p) {
    return h('div', { className: 'mh-empty' },
      h('span', { className: 'mh-empty__icon' }, h(Icon, { name: p.icon || 'journal', size: 28 })),
      h('p', { className: 'mh-empty__title' }, p.title),
      p.children ? h('p', { className: 'mh-empty__body' }, p.children) : null,
      p.action || null);
  }

  /* ---------- Toast ---------- */
  function Toast(p) {
    return h('div', { className: cx('mh-toast', p.tone === 'danger' && 'mh-toast--danger'), role: p.tone === 'danger' ? 'alert' : 'status' },
      p.icon !== false ? h(Icon, { name: p.icon || 'check', size: 20 }) : null,
      h('span', { className: 'mh-toast__msg' }, p.children),
      p.action ? h('button', { type: 'button', className: 'mh-toast__action', onClick: p.onAction }, p.action) : null);
  }

  /* ---------- Sheet ---------- */
  function Sheet(p) {
    var platform = p.platform || 'ios';
    return h('div', { className: cx('mh-sheet-wrap', p.inline && 'is-inline') },
      p.inline ? null : h('div', { className: 'mh-scrim', onClick: p.onClose }),
      h('div', { className: cx('mh-sheet', 'mh-sheet--' + platform), role: 'dialog', 'aria-modal': p.inline ? undefined : 'true', 'aria-label': p.title },
        h('span', { className: 'mh-sheet__grabber', 'aria-hidden': 'true' }),
        h('header', { className: 'mh-sheet__head' },
          h('h2', { className: 'mh-sheet__title' }, p.title),
          p.onClose ? h(IconButton, { icon: 'close', label: 'Close', variant: 'soft', onClick: p.onClose }) : null),
        h('div', { className: 'mh-sheet__body' }, p.children),
        p.actions ? h('footer', { className: 'mh-sheet__actions' }, p.actions) : null));
  }

  /* ---------- TabBar ---------- */
  function TabBar(p) {
    var platform = p.platform || 'ios';
    var st = useControllable(p.value, p.defaultValue || (p.items && p.items[0] && p.items[0].id), p.onChange);
    return h('nav', { className: cx('mh-tabbar', 'mh-tabbar--' + platform), 'aria-label': 'Main' },
      (p.items || []).map(function (it) {
        var on = it.id === st[0];
        return h('button', { key: it.id, type: 'button', className: cx('mh-tab', on && 'is-on'), 'aria-current': on ? 'page' : undefined,
          onClick: function () { st[1](it.id); } },
          h('span', { className: 'mh-tab__icon' }, h(Icon, { name: it.icon })),
          h('span', { className: 'mh-tab__label' }, it.label));
      }));
  }

  /* ---------- SideNav ---------- */
  function SideNav(p) {
    var st = useControllable(p.value, p.defaultValue || (p.items && p.items[0] && p.items[0].id), p.onChange);
    return h('nav', { className: 'mh-sidenav', 'aria-label': 'Main' },
      h('div', { className: 'mh-sidenav__brand' }, p.brand || 'Muhasabah'),
      h('ul', { className: 'mh-sidenav__list' },
        (p.items || []).map(function (it) {
          var on = it.id === st[0];
          return h('li', { key: it.id },
            h('button', { type: 'button', className: cx('mh-sidenav__item', on && 'is-on'), 'aria-current': on ? 'page' : undefined,
              onClick: function () { st[1](it.id); } }, h(Icon, { name: it.icon, size: 22 }), h('span', null, it.label)));
        })),
      p.footer ? h('div', { className: 'mh-sidenav__foot' }, p.footer) : null);
  }


  /* ---------- Motif: abstract time-of-day art from the brand's shapes ---------- */
  var DOTS = [[1,2,1,3],[2,1,3,2],[1,3,2,1]];
  function twinkleDots(x0, y0, step) {
    var out = [];
    for (var r = 0; r < DOTS.length; r++) for (var c = 0; c < DOTS[r].length; c++) {
      out.push(h('rect', { key: r + '-' + c, x: x0 + c * step, y: y0 + r * step, width: 8, height: 8, rx: 2,
        className: 'mh-motif__dot mh-anim-twinkle p' + DOTS[r][c], style: { animationDelay: ((r * 4 + c) * 0.45) + 's' } }));
    }
    return out;
  }
  function Motif(p) {
    var v = p.variant || 'day';
    var ground = p.ground === 'surface' ? 'var(--surface)' : (p.ground === 'raised' ? 'var(--surface-raised)' : 'var(--canvas)');
    var kids = [];
    kids.push(h('path', { key: 'orbit', d: 'M24 200 A156 150 0 0 1 336 200', className: 'mh-motif__orbit' }));
    if (v === 'return') {
      kids.push(h('path', { key: 'door', d: 'M176 200V100a62 62 0 0 1 124 0v100z', className: 'mh-motif__arch mh-anim-breathe' }));
      kids.push(h('path', { key: 'doorin', d: 'M202 200V114a36 36 0 0 1 72 0v86', className: 'mh-motif__line' }));
      kids.push(h('circle', { key: 'glow', cx: 238, cy: 122, r: 12, className: 'mh-motif__sun mh-anim-drift' }));
      [0, 1, 2, 3, 4].forEach(function (i) {
        kids.push(h('rect', { key: 's' + i, x: 28 + i * 28, y: 186, width: 12, height: 12, rx: 3,
          className: 'mh-motif__dot mh-anim-step p' + (i < 4 ? i + 1 : 4), style: { animationDelay: (i * 0.5) + 's' } }));
      });
    } else {
      kids.push(h('path', { key: 'a1', d: 'M214 200V100a60 60 0 0 1 120 0v100z', className: 'mh-motif__arch mh-anim-breathe' }));
      kids.push(h('path', { key: 'a1in', d: 'M240 200V118a34 34 0 0 1 68 0v82', className: 'mh-motif__line' }));
      kids.push(h('path', { key: 'a2', d: 'M150 200V144a24 24 0 0 1 48 0v56z', className: 'mh-motif__arch2' }));
      var sun = { dawn: [118, 150, 16], day: [170, 52, 15], dusk: [118, 96, 16], night: [120, 58, 15] }[v] || [170, 52, 15];
      if (v === 'night') {
        kids.push(h('g', { key: 'moon', className: 'mh-anim-drift' },
          h('circle', { cx: sun[0], cy: sun[1], r: sun[2], className: 'mh-motif__sun' }),
          h('circle', { cx: sun[0] + 7, cy: sun[1] - 5, r: sun[2] - 1, style: { fill: ground } })));
        [[60, 40], [86, 82], [176, 30], [40, 96]].forEach(function (s, i) {
          kids.push(h('circle', { key: 'st' + i, cx: s[0], cy: s[1], r: 1.6, className: 'mh-motif__star mh-anim-twinkle', style: { animationDelay: (i * 0.9) + 's' } }));
        });
      } else {
        kids.push(h('circle', { key: 'sun', cx: sun[0], cy: sun[1], r: sun[2], className: 'mh-motif__sun mh-anim-drift' + (v === 'day' ? ' is-day' : '') }));
      }
      kids = kids.concat(twinkleDots(24, 150, 14));
    }
    kids.push(h('line', { key: 'hz', x1: 0, y1: 199.5, x2: 360, y2: 199.5, className: 'mh-motif__horizon' }));
    return h('svg', { className: cx('mh-motif', p.animated === false && 'is-still', p.className), viewBox: '0 0 360 200',
      preserveAspectRatio: p.align === 'center' ? 'xMidYMax meet' : 'xMaxYMax meet', 'aria-hidden': 'true', focusable: 'false',
      style: { height: p.height || 160 } }, kids);
  }

  /* ---------- DayArc: the day as the sun's path, with the five prayers on it ---------- */
  function arcPoint(t) { var x = 20 + 300 * t, u = (x - 170) / 150; return [x, 104 - 84 * Math.sqrt(Math.max(0, 1 - u * u))]; }
  function labelSpots(ts) {
    var xs = ts.map(function (t) { return arcPoint(t)[0] / 340 * 100; }), gap = 15, i;
    for (i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] < gap) xs[i] = xs[i - 1] + gap;
    if (xs.length && xs[xs.length - 1] > 96) { xs[xs.length - 1] = 96; for (i = xs.length - 2; i >= 0; i--) if (xs[i + 1] - xs[i] < gap) xs[i] = xs[i + 1] - gap; }
    return xs;
  }
  function DayArc(p) {
    var now = Math.max(0, Math.min(1, p.now || 0)), np = arcPoint(now);
    var marks = (p.prayers || []).map(function (pr, i) {
      var pt = arcPoint(pr.at);
      return h('circle', { key: i, cx: pt[0], cy: pt[1], r: 6.5, className: 'mh-dayarc__mark is-' + (pr.status || 'upcoming') });
    });
    return h('figure', { className: 'mh-dayarc', role: 'img', 'aria-label': p.ariaLabel || p.title },
      h('div', { className: 'mh-dayarc__stage' },
        h('svg', { viewBox: '0 0 340 116', 'aria-hidden': 'true', className: 'mh-dayarc__svg' },
          h('path', { d: 'M20 104 A150 84 0 0 1 320 104', className: 'mh-dayarc__track' }),
          now > 0 ? h('path', { d: 'M20 104 A150 84 0 0 1 ' + np[0].toFixed(1) + ' ' + np[1].toFixed(1), className: 'mh-dayarc__done' }) : null,
          h('line', { x1: 4, y1: 104.5, x2: 336, y2: 104.5, className: 'mh-dayarc__horizon' }),
          marks,
          h('circle', { cx: np[0], cy: np[1], r: 7, className: 'mh-dayarc__pulse mh-anim-pulse' }),
          h('circle', { cx: np[0], cy: np[1], r: 7, className: 'mh-dayarc__now' })),
        h('div', { className: 'mh-dayarc__center' },
          p.caption ? h('span', { className: 'mh-dayarc__caption' }, p.caption) : null,
          p.title ? h('span', { className: 'mh-dayarc__title' }, p.title) : null)),
      h('figcaption', { className: 'mh-dayarc__labels' }, (function () {
        var spots = labelSpots((p.prayers || []).map(function (pr) { return pr.at; }));
        return (p.prayers || []).map(function (pr, i) {
          return h('span', { key: i, className: cx('mh-dayarc__label', pr.status === 'upcoming' && 'is-upcoming'), style: { left: spots[i] + '%' } }, pr.name);
        });
      })()));
  }

  /* ---------- Loader and Skeleton ---------- */
  function Loader(p) {
    return h('div', { className: 'mh-loader', role: 'status' },
      h('svg', { viewBox: '0 0 48 56', width: p.size || 40, height: (p.size || 40) * 56 / 48, 'aria-hidden': 'true' },
        h('path', { d: 'M8 52V24a16 16 0 0 1 32 0v28', className: 'mh-loader__track' }),
        h('path', { d: 'M8 52V24a16 16 0 0 1 32 0v28', pathLength: 100, className: 'mh-loader__draw' })),
      p.label ? h('span', { className: 'mh-loader__label' }, p.label) : h('span', { className: 'mh-visually-hidden' }, 'Loading'));
  }
  function Skeleton(p) {
    return h('span', { className: 'mh-skeleton', 'aria-hidden': 'true', style: { width: p.width || '100%', height: p.height || 16, borderRadius: p.radius || 8, animationDelay: (p.delay || 0) + 's' } });
  }


  /* ---------- PasswordField ---------- */
  function PasswordField(p) {
    var autoId = useId('mh-pw-'); var id = p.id || autoId;
    var vis = useState(!!p.defaultVisible);
    var rest = omit(p, ['label', 'helper', 'error', 'id', 'className', 'requirements', 'defaultVisible']);
    var reqs = p.requirements || [];
    var describedBy = [p.error || p.helper ? id + '-help' : null, reqs.length ? id + '-req' : null].filter(Boolean).join(' ') || undefined;
    return h('div', { className: cx('mh-field', p.error && 'has-error', p.className) },
      h('label', { className: 'mh-field__label', htmlFor: id }, p.label || 'Password'),
      h('div', { className: 'mh-field__wrap' },
        h('input', Object.assign({ id: id, type: vis[0] ? 'text' : 'password', className: 'mh-field__input mh-field__input--trail', autoComplete: 'current-password', spellCheck: false,
          'aria-invalid': p.error ? 'true' : undefined, 'aria-describedby': describedBy }, rest)),
        h('button', { type: 'button', className: 'mh-field__toggle', 'aria-label': vis[0] ? 'Hide password' : 'Show password', 'aria-pressed': vis[0] ? 'true' : 'false',
          onClick: function () { vis[1](!vis[0]); } }, h(Icon, { name: vis[0] ? 'eye-off' : 'eye', size: 20 }))),
      reqs.length ? h('ul', { id: id + '-req', className: 'mh-field__reqs' }, reqs.map(function (r, i) {
        return h('li', { key: i, className: cx('mh-field__req', r.met && 'is-met') },
          r.met ? h(Icon, { name: 'check', size: 16 }) : h('span', { className: 'mh-field__reqdot', 'aria-hidden': 'true' }),
          h('span', null, r.label), h('span', { className: 'mh-visually-hidden' }, r.met ? ' (done)' : ' (not yet)'));
      })) : null,
      (p.error || p.helper) ? h('p', { id: id + '-help', className: 'mh-field__help' }, p.error || p.helper) : null);
  }

  /* ---------- Notice: an inline message inside a form or screen ---------- */
  function Notice(p) {
    var tone = p.tone || 'neutral';
    return h('div', { className: cx('mh-notice', 'mh-notice--' + tone), role: tone === 'danger' ? 'alert' : 'status' },
      h('span', { className: 'mh-notice__icon' }, h(Icon, { name: p.icon || (tone === 'danger' ? 'alert' : tone === 'success' ? 'check' : 'bell'), size: 20 })),
      h('div', { className: 'mh-notice__text' },
        p.title ? h('p', { className: 'mh-notice__title' }, p.title) : null,
        p.children ? h('p', { className: 'mh-notice__body' }, p.children) : null,
        (p.actionLabel || p.secondaryLabel) ? h('div', { className: 'mh-notice__actions' },
          p.actionLabel ? h('button', { type: 'button', className: 'mh-notice__action', onClick: p.onAction }, p.actionLabel) : null,
          p.secondaryLabel ? h('button', { type: 'button', className: 'mh-notice__action', onClick: p.onSecondary }, p.secondaryLabel) : null) : null));
  }


  /* ---------- OTPInput: a 6-digit code ---------- */
  function OTPInput(p) {
    var len = p.length || 6;
    var autoId = useId('mh-otp-'); var id = p.id || autoId;
    var st = useControllable(p.value, p.defaultValue || '', p.onChange);
    var foc = useState(false);
    var val = (st[0] || '').replace(/\D/g, '').slice(0, len);
    var showFocus = p.showFocus || foc[0];
    var boxes = [];
    for (var i = 0; i < len; i++) {
      var active = showFocus && !p.disabled && (i === Math.min(val.length, len - 1)) && !(val.length === len && i !== len - 1);
      boxes.push(h('span', { key: i, 'aria-hidden': 'true', className: cx('mh-otp__box', val[i] && 'is-filled', active && 'is-active') },
        val[i] || '', active && !val[i] ? h('span', { className: 'mh-otp__caret' }) : null));
      if (len === 6 && i === 2) boxes.push(h('span', { key: 'gap', className: 'mh-otp__gap', 'aria-hidden': 'true' }));
    }
    return h('div', { className: cx('mh-otp', p.error && 'has-error', p.disabled && 'is-disabled', p.className) },
      h('label', { className: 'mh-visually-hidden', htmlFor: id }, p.label || 'Verification code'),
      h('div', { className: 'mh-otp__boxes' }, boxes,
        h('input', { id: id, className: 'mh-otp__input', value: val, inputMode: 'numeric', autoComplete: 'one-time-code', pattern: '\\d*', maxLength: len,
          disabled: p.disabled, 'aria-invalid': p.error ? 'true' : undefined, 'aria-describedby': p.error ? id + '-err' : undefined,
          onFocus: function () { foc[1](true); }, onBlur: function () { foc[1](false); },
          onChange: function (e) { var v = e.target.value.replace(/\D/g, '').slice(0, len); st[1](v); if (v.length === len && p.onComplete) p.onComplete(v); } })),
      p.error ? h('p', { id: id + '-err', className: 'mh-field__help mh-otp__error' }, p.error) : null);
  }


  /* ---------- SelectField: a field that opens a picker (sheet, menu or native) ---------- */
  function SelectField(p) {
    var autoId = useId('mh-sel-'); var id = p.id || autoId;
    return h('div', { className: cx('mh-field', p.error && 'has-error', p.className) },
      h('span', { className: 'mh-field__label', id: id + '-l' }, p.label),
      h('button', { type: 'button', id: id, className: cx('mh-field__input', 'mh-select', !p.value && 'is-empty'), onClick: p.onClick, disabled: p.disabled,
        'aria-haspopup': 'dialog', 'aria-labelledby': id + '-l ' + id, 'aria-invalid': p.error ? 'true' : undefined, 'aria-describedby': (p.error || p.helper) ? id + '-help' : undefined },
        p.icon ? h(Icon, { name: p.icon, size: 20 }) : null,
        h('span', { className: 'mh-select__value' }, p.value || p.placeholder || 'Choose'),
        h(Icon, { name: 'chevron-down', size: 20, className: 'mh-select__chev' })),
      (p.error || p.helper) ? h('p', { id: id + '-help', className: 'mh-field__help' }, p.error || p.helper) : null);
  }

  /* ---------- RadioGroup: one choice from a short list, as rows ---------- */
  function RadioGroup(p) {
    var opts = p.options || [];
    var st = useControllable(p.value, p.defaultValue !== undefined ? p.defaultValue : null, p.onChange);
    return h('div', { className: 'mh-radio', role: 'radiogroup', 'aria-label': p.label },
      opts.map(function (o) {
        var on = o.value === st[0];
        return h('button', { key: o.value, type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', className: cx('mh-radio__row', on && 'is-on'),
          onClick: function () { st[1](o.value); } },
          h('span', { className: 'mh-radio__dot', 'aria-hidden': 'true' }),
          h('span', { className: 'mh-radio__text' },
            h('span', { className: 'mh-radio__label' }, o.label),
            o.description ? h('span', { className: 'mh-radio__desc' }, o.description) : null),
          o.meta ? h('span', { className: 'mh-radio__meta' }, o.meta) : null);
      }));
  }

  /* ---------- SectionTabs ---------- */
  function SectionTabs(p) {
    var items = p.items || [];
    var st = useControllable(p.value, p.defaultValue || (items[0] && items[0].id), p.onChange);
    return h('nav', { className: 'mh-stabs', 'aria-label': p.label },
      h('div', { className: 'mh-stabs__row', role: 'tablist' },
        items.map(function (it) {
          var on = it.id === st[0];
          return h('button', { key: it.id, type: 'button', role: 'tab', 'aria-selected': on ? 'true' : 'false',
            className: cx('mh-stabs__tab', on && 'is-on'), onClick: function () { st[1](it.id); } }, it.label);
        })));
  }

  /* ---------- Stepper ---------- */
  function Stepper(p) {
    var step = Number(p.step) || 1;
    var min = p.min !== undefined ? Number(p.min) : 0, max = p.max !== undefined ? Number(p.max) : Infinity;
    var st = useControllable(p.value !== undefined ? Number(p.value) : undefined, p.defaultValue !== undefined ? Number(p.defaultValue) : min, p.onChange);
    var v = st[0];
    var amount = (step === 1 ? 'one' : String(step)) + (p.unit ? ' ' + p.unit : '');
    var lessWord = p.lessWord || (step === 1 ? 'fewer' : 'less'), moreWord = p.moreWord || 'more';
    function btn(icon, label, next, off) {
      return h('button', { type: 'button', className: 'mh-stepper__btn', 'aria-label': label, disabled: off || p.disabled,
        onClick: function () { st[1](next); } }, h('span', { className: 'mh-stepper__disc' }, h(Icon, { name: icon, size: 20 })));
    }
    return h('div', { className: 'mh-stepper', role: 'group', 'aria-label': p.label },
      btn('minus', p.label + ', ' + amount + ' ' + lessWord, Math.max(min, v - step), v <= min),
      h('span', { className: cx('mh-stepper__value', p.signed && v !== 0 && 'is-changed'), role: 'status' },
        (p.signed && v > 0 ? '+' : '') + String(v).replace('-', '\u2212') + (p.suffix ? ' ' + p.suffix : '')),
      btn('plus', p.label + ', ' + amount + ' ' + moreWord, Math.min(max, v + step), v >= max));
  }

  /* ---------- Rating ---------- */
  function Rating(p) {
    var max = Number(p.max) || 5, vals = [];
    for (var i = 1; i <= max; i++) vals.push(String(i));
    var st = useControllable(p.value !== undefined ? String(p.value) : undefined, p.defaultValue !== undefined ? String(p.defaultValue) : undefined, p.onChange);
    return h('div', { className: 'mh-rating' },
      h('div', { className: 'mh-rating__row', role: 'radiogroup', 'aria-label': p.label },
        vals.map(function (x) {
          var on = x === st[0];
          var name = x + (x === '1' && p.lowLabel ? ', ' + p.lowLabel : '') + (x === String(max) && p.highLabel ? ', ' + p.highLabel : '');
          return h('button', { key: x, type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', 'aria-label': name,
            className: cx('mh-rating__opt', on && 'is-on'), onClick: function () { st[1](x); } }, x);
        })),
      (p.lowLabel || p.highLabel) ? h('div', { className: 'mh-rating__ends', 'aria-hidden': 'true' },
        h('span', null, p.lowLabel || ''), h('span', null, p.highLabel || '')) : null);
  }

  /* ---------- DayStrip ---------- */
  function DayStrip(p) {
    var days = p.days || [];
    var st = useControllable(p.value, p.defaultValue, p.onChange);
    return h('div', { className: 'mh-days', role: 'radiogroup', 'aria-label': p.label || 'Day' },
      days.map(function (d) {
        var on = d.value === st[0];
        return h('button', { key: d.value, type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', 'aria-label': d.label,
          className: cx('mh-days__day', on && 'is-on', d.today && 'is-today'), onClick: function () { st[1](d.value); } },
          h('span', { className: 'mh-days__dow' }, d.weekday), h('span', { className: 'mh-days__n' }, d.date));
      }));
  }

  /* ---------- QuickLog ---------- */
  function QuickLog(p) {
    var cols = Number(p.columns) || 4;
    return h('div', { className: 'mh-quick', role: 'group', 'aria-label': p.label, style: { gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))' } },
      (p.items || []).map(function (it) {
        return h('button', { key: it.id || it.label, type: 'button', className: 'mh-quick__tile',
          onClick: function () { if (p.onSelect) p.onSelect(it.id || it.label); } },
          h(Icon, { name: it.icon, size: 22 }), h('span', { className: 'mh-quick__label' }, it.label));
      }));
  }

  /* ---------- BarList ---------- */
  function BarList(p) {
    var items = p.items || [];
    var top = Number(p.max) || items.reduce(function (m, it) { return Math.max(m, Number(it.value) || 0); }, 0) || 1;
    return h('ul', { className: 'mh-bars', 'aria-label': p.label },
      items.map(function (it) {
        var shown = it.display !== undefined ? it.display : String(it.value);
        return h('li', { key: it.label, className: 'mh-bars__item' },
          h('div', { className: 'mh-bars__head' }, h('span', { className: 'mh-bars__label' }, it.label), h('span', { className: 'mh-bars__value' }, shown)),
          h('div', { className: 'mh-bars__track', 'aria-hidden': 'true' },
            h('div', { className: 'mh-bars__fill', style: { inlineSize: Math.max(2, Math.round((Number(it.value) || 0) / top * 100)) + '%' } })));
      }));
  }

  /* ---------- Avatar ---------- */
  function Avatar(p) {
    var size = p.size || 'md';
    return h('span', { className: cx('mh-avatar', 'mh-avatar--' + (p.tone || 'teal'), 'mh-avatar--' + size), role: p.label ? 'img' : undefined,
      'aria-label': p.label, 'aria-hidden': p.label ? undefined : 'true' }, initials(p.name));
  }

  var api = {
    Icon: Icon, Button: Button, IconButton: IconButton, Chip: Chip, SegmentedControl: SegmentedControl, Switch: Switch,
    TextField: TextField, ReflectionField: ReflectionField, Card: Card, StatCard: StatCard, ProgressArc: ProgressArc,
    PrayerLog: PrayerLog, RhythmCalendar: RhythmCalendar, ReturnBanner: ReturnBanner, AyahCard: AyahCard,
    ListGroup: ListGroup, ListRow: ListRow, MemberSwitcher: MemberSwitcher, EmptyState: EmptyState, Toast: Toast,
    Sheet: Sheet, TabBar: TabBar, SideNav: SideNav, Motif: Motif, DayArc: DayArc, Loader: Loader, Skeleton: Skeleton, PasswordField: PasswordField, Notice: Notice, OTPInput: OTPInput, SelectField: SelectField, RadioGroup: RadioGroup, SectionTabs: SectionTabs, Stepper: Stepper, Rating: Rating, DayStrip: DayStrip, QuickLog: QuickLog, BarList: BarList, Avatar: Avatar, icons: Object.keys(ICONS)
  };
  window.Muhasabah = Object.assign(window.Muhasabah || {}, api);
})();

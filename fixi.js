(() => {
	if (document.__fixi_mo) return
	let send = (elt, type, detail, bub) => elt.dispatchEvent(new CustomEvent("fx:" + type, {detail, cancelable: true, bubbles: bub !== false, composed: true}))
	let attr = (elt, name, def) => elt.getAttribute(name) || def
	let dflt = (name, def) => window.fixiCfg?.[name] ?? def
	let ignore = (elt) => elt.closest("[fx-ignore]")
	let doSwap = (cfg) => {
		let {swap, target, text} = cfg
		if (swap instanceof Function) return swap(cfg)
		if (/(before|after)(begin|end)/.test(swap)) target.insertAdjacentHTML(swap, text)
		else if (swap in target) target[swap] = text
		else if (swap !== "none") throw swap
	}
	let init = (elt) => {
		let options = {}
		if (elt.__fixi || ignore(elt) || !send(elt, "init", {options})) return
		elt.__fixi = async (evt) => {
			let reqs = elt.__fixi.requests ||= new Set()
			let form = elt.form || elt.closest("form")
			let body = new FormData(form ?? undefined, evt.submitter)
			if (elt.name && !evt.submitter && (!form || (elt.form === form && elt.type === "submit"))) body.append(elt.name, elt.value)
			let ac = new AbortController()
			let cfg = {
				trigger: evt,
				action: attr(elt, "fx-action"),
				method: attr(elt, "fx-method", "GET").toUpperCase(),
				target: document.querySelector(attr(elt, "fx-target")) ?? elt,
				swap: attr(elt, "fx-swap", dflt("swap", "outerHTML")),
				body,
				drop: reqs.size,
				headers: {"FX-Request": "true", ...dflt("headers")},
				abort: ac.abort.bind(ac),
				signal: ac.signal,
				preventTrigger: true,
				transition: dflt("transition", document.startViewTransition?.bind(document)),
				fetch: fetch.bind(window)
			}
			let go = send(elt, "config", {cfg, requests: reqs})
			if (cfg.preventTrigger) evt.preventDefault()
			if (!go || cfg.drop) return
			if (/GET|DELETE/.test(cfg.method)) {
				let params = new URLSearchParams(cfg.body)
				if (params.size) cfg.action += (/\?/.test(cfg.action) ? "&" : "?") + params
				cfg.body = null
			}
			reqs.add(cfg)
			try {
				if (cfg.confirm && !await cfg.confirm()) return
				if (!send(elt, "before", {cfg, requests: reqs})) return
				cfg.response = await cfg.fetch(cfg.action, cfg)
				cfg.text = await cfg.response.text()
				if (!send(elt, "after", {cfg})) return
			} catch (error) {
				return send(elt, "error", {cfg, error})
			} finally {
				reqs.delete(cfg)
				send(elt, "finally", {cfg})
			}
			await (cfg.transition ? cfg.transition(() => doSwap(cfg)).finished : doSwap(cfg))
			send(elt, "swapped", {cfg})
			if (!document.contains(elt)) send(document, "swapped", {cfg})
		}
		elt.__fixi.evt = attr(elt, "fx-trigger", elt.matches("form") ? "submit" : elt.matches("input:not([type=button]),select,textarea") ? "change" : "click")
		elt.addEventListener(elt.__fixi.evt, elt.__fixi, options)
		send(elt, "inited", {}, false)
	}
	let process = (n) => {
		if (n.matches?.("[fx-action]")) init(n)
		n.querySelectorAll?.("[fx-action]").forEach(init)
	}
	document.__fixi_mo = new MutationObserver((recs) => {
		for (let r of recs) for (let n of r.addedNodes) process(n)
	})
	document.addEventListener("fx:process", (evt) => process(evt.target))
	document.addEventListener("DOMContentLoaded", () => {
		document.__fixi_mo.observe(document.documentElement, {childList: true, subtree: true})
		process(document.body)
	})
})()

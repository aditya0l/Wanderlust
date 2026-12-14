/* Admin panel. Edits a working copy of the site content and saves it through SiteData.
   Save keeps a draft in this browser; Publish writes it to Firestore (site/live) for every visitor.
   Sign-in is Firebase Auth (email and password); only users listed in admin/{uid} get in. */
SiteData.ready.then(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inr = n => "₹" + Number(n || 0).toLocaleString("en-IN");
  const cr = n => `${Number(n || 0).toLocaleString("en-IN")} credit${Number(n) === 1 ? "" : "s"}`;
  const clone = o => JSON.parse(JSON.stringify(o));
  const slug = s => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
  const TAGS = [["india", "India"], ["intl", "Abroad"], ["mountains", "Mountains"], ["coast", "Coast"], ["heritage", "Heritage"], ["romantic", "Romantic"], ["visa-easy", "Easy visa"]];
  const I = {
    up: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m4 10 4-4 4 4"/></svg>',
    down: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m4 6 4 4 4-4"/></svg>',
    edit: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.5 3 13 5.5 6 12.5H3.5V10Z"/></svg>',
    trash: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M5 4.5l.6 8.5h4.8l.6-8.5"/></svg>',
    x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m4 4 8 8M12 4l-8 8"/></svg>',
    plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 3v10M3 8h10"/></svg>',
    play: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M5 3.5v9l7.5-4.5Z"/></svg>',
    stop: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="4" y="4" width="8" height="8" rx="1"/></svg>',
    info: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="7.5"/><path d="M10 9v5M10 6.2v.3"/></svg>',
    alert: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 3 18 16.5H2Z"/><path d="M10 8v4M10 14.2v.3"/></svg>',
    itin: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="3.5" cy="3.5" r="1.5"/><circle cx="3.5" cy="12.5" r="1.5"/><path d="M3.5 5v6M7 3.5h6M7 8h6M7 12.5h6"/></svg>',
    down2: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10"/></svg>',
  };

  let site = clone(SiteData.get());
  window.SITE = site;                      // so music previews use the working copy
  let dirty = false, tab = "packages";

  let tT;
  const toast = m => { const t = $("toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tT); tT = setTimeout(() => t.classList.remove("show"), 3200); };
  function markDirty() { dirty = true; $("status").classList.add("dirty"); $("statusText").textContent = "Unsaved changes"; counts(); }
  function save() {
    try { SiteData.saveDraft(site); dirty = false; $("status").classList.remove("dirty"); $("statusText").textContent = "Saved in this browser"; toast("Saved. Reload the website to see your changes."); }
    catch (e) { toast(e.message); }
  }
  addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
  addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); save(); } if (e.key === "Escape") closeDrawer(); });

  /* ---------- gate: Firebase Auth, then a check that this user is an admin ---------- */
  const auth = firebase.auth(), fdb = firebase.firestore();
  let opened = false;
  const gateMsg = {
    "auth/invalid-credential": "That email and password don't match. Check them and try again.",
    "auth/wrong-password": "That email and password don't match. Check them and try again.",
    "auth/user-not-found": "That email and password don't match. Check them and try again.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes, then try again.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "auth/operation-not-allowed": "Email sign-in isn't switched on in Firebase yet (Authentication → Sign-in method).",
    "auth/configuration-not-found": "Authentication isn't set up in Firebase yet (Authentication → Get started).",
  };
  $("gateForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("email").value.trim(), pass = $("pass").value, btn = $("gateBtn");
    if (!email || !pass) { $("gateErr").textContent = "Enter your admin email and password."; return; }
    btn.disabled = true; btn.textContent = "Signing in…"; $("gateErr").textContent = "";
    try { await auth.signInWithEmailAndPassword(email, pass); }
    catch (err) { $("gateErr").textContent = gateMsg[err.code] || err.message; $("pass").select(); }
    finally { btn.disabled = false; btn.textContent = "Sign in"; }
  });
  auth.onAuthStateChanged(async u => {
    if (!u) { if (opened) location.reload(); return; }
    let ok = false;
    try { ok = (await fdb.doc("admin/" + u.uid).get()).exists; } catch (err) {}
    if (!ok) {
      $("gateErr").innerHTML = `Signed in as ${esc(u.email)}, but this account isn't an admin. In Firestore, add a document <b>admin/${esc(u.uid)}</b>, then sign in again.`;
      auth.signOut(); return;
    }
    opened = true; open();
  });
  $("signOut").addEventListener("click", () => { if (dirty && !confirm("You have unsaved changes. Sign out anyway?")) return; dirty = false; auth.signOut(); });

  async function open() { $("gate").hidden = true; $("admin").hidden = false; loadEnquiries(); if (SiteData.hasDraft()) $("statusText").textContent = "Saved in this browser"; counts(); go(location.hash.slice(1) || "packages"); }

  /* ---------- tabs ---------- */
  const VIEWS = { packages: vPackages, slides: vSlides, sounds: vSounds, partners: vPartners, search: vSearch, reviews: vReviews, office: vOffice, legal: vLegal, customers: vCustomers, enquiries: vEnquiries, publish: vPublish };
  function go(t) { if (!VIEWS[t]) t = "packages"; tab = t; history.replaceState(null, "", "#" + t); document.querySelectorAll(".tab").forEach(b => b.dataset.tab === t ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")); VIEWS[t]($("main")); }
  document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => go(b.dataset.tab)));
  $("saveBtn").addEventListener("click", save);
  function counts() {
    $("cPackages").textContent = site.packages.length; $("cSlides").textContent = site.slides.length; $("cPartners").textContent = site.partners.length;
    const withFile = Object.values(site.sounds).filter(s => s.file).length; $("cSounds").textContent = `${withFile}/${Object.keys(site.sounds).length}`;
    const n = enqs.filter(e => e.status === "new").length; const c = $("cEnquiries"); c.textContent = n || enqs.length || ""; c.classList.toggle("new", n > 0);
  }
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  function confirmBtn(btn, run) { if (btn.dataset.armed) { run(); return; } btn.dataset.armed = 1; btn.classList.add("confirm"); const old = btn.innerHTML; btn.textContent = "Tap again to confirm"; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.classList.remove("confirm"); btn.innerHTML = old; } }, 3500); }

  /* ---------- images ---------- */
  function compress(file, max = 1600) {
    return new Promise((res, rej) => {
      if (!/^image\//.test(file.type)) return rej(new Error("Choose an image file (JPG, PNG or WebP)."));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, max / img.width); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", .82)); };
      img.onerror = () => rej(new Error("That image couldn't be read. Try a JPG or PNG."));
      img.src = url;
    });
  }
  const imgField = (id, value, label = "Photo") => `
    <div class="field full"><label for="${id}">${label}</label>
      <div class="preview"><img id="${id}Prev" src="${esc(SiteData.img(value, 400))}" alt="">
        <div style="display:grid;gap:8px"><input class="input" id="${id}" value="${esc(value && value.startsWith("data:") ? "" : value)}" placeholder="Unsplash id (photo-…) or image link">
          <label class="btn btn-quiet" style="justify-self:start;cursor:pointer">Upload photo<input type="file" accept="image/*" id="${id}File" hidden></label>
          <span class="hint">${value && value.startsWith("data:") ? "Using an uploaded photo. " : ""}Shows on the site as soon as you publish; within about 15 minutes it is optimised and served from the site automatically.</span></div></div></div>`;
  function bindImg(id, set) {
    $(id).addEventListener("input", e => { const v = e.target.value.trim(); set(v); $(id + "Prev").src = SiteData.img(v, 400); });
    $(id + "File").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; try { const d = await compress(f); set(d); $(id + "Prev").src = d; $(id).value = ""; toast("Photo uploaded."); } catch (err) { toast(err.message); } });
  }

  /* ---------- drawer ---------- */
  let drawerReturn;
  function openDrawer(html, onReady) { drawerReturn = document.activeElement; $("drawerPanel").innerHTML = html; $("drawer").classList.add("open"); document.body.style.overflow = "hidden"; onReady && onReady(); setTimeout(() => ($("drawerPanel").querySelector("input,select,textarea") || {}).focus?.(), 60); }
  function fillDrawer(html, onReady) { $("drawerPanel").innerHTML = html; onReady && onReady(); setTimeout(() => ($("drawerPanel").querySelector("input,select,textarea") || {}).focus?.(), 60); }
  function closeDrawer() { if (!$("drawer").classList.contains("open")) return; $("drawer").classList.remove("open"); document.body.style.overflow = ""; drawerReturn?.focus?.(); }
  $("drawer").addEventListener("click", e => { if (e.target === $("drawer")) closeDrawer(); });

  /* =================== packages =================== */
  function vPackages(m) {
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Packages</h1><p class="muted">Edit prices right in the table. Open a package to change its photo, route, music and local notes; the list icon edits its day-by-day itinerary. Hidden packages stay saved but don't show on the site.</p></div>
        <button class="btn btn-primary" id="addPkg">${I.plus} Add package</button></div>
      <div class="card table-wrap"><table>
        <thead><tr><th></th><th>Package</th><th class="hide-sm">Nights</th><th>Price from</th><th class="hide-sm">Music</th><th>On site</th><th></th></tr></thead>
        <tbody>${site.packages.map((p, i) => `
          <tr class="${p.visible === false ? "hidden-row" : ""}">
            <td><img class="thumb" src="${esc(SiteData.img(p.img, 200))}" alt=""></td>
            <td class="cell-main"><b>${esc(p.name)}</b><span>${esc(p.region || p.sub)}</span></td>
            <td class="hide-sm num">${p.nights}</td>
            <td><input class="input price" type="number" min="0" step="500" value="${p.price}" data-price="${i}" aria-label="Price for ${esc(p.name)}"></td>
            <td class="hide-sm">${site.sounds[p.sound] ? `<span class="pill ${site.sounds[p.sound].file ? "ok" : "mute"}">${esc(site.sounds[p.sound].place)}</span>` : `<span class="pill mute">None</span>`}</td>
            <td><input type="checkbox" class="switch" data-vis="${i}" ${p.visible !== false ? "checked" : ""} aria-label="Show ${esc(p.name)} on the site"></td>
            <td><div class="acts"><button class="icon-btn" data-up="${i}" ${i ? "" : "disabled"} aria-label="Move up">${I.up}</button><button class="icon-btn" data-down="${i}" ${i < site.packages.length - 1 ? "" : "disabled"} aria-label="Move down">${I.down}</button><button class="icon-btn" data-itin="${i}" aria-label="Itinerary for ${esc(p.name)}" title="Day-by-day itinerary">${I.itin}</button><button class="icon-btn" data-edit="${i}" aria-label="Edit ${esc(p.name)}">${I.edit}</button></div></td>
          </tr>`).join("")}</tbody></table></div>`;
    m.querySelectorAll("[data-price]").forEach(inp => inp.addEventListener("input", () => { const v = Math.max(0, Math.round(+inp.value || 0)); site.packages[+inp.dataset.price].price = v; markDirty(); }));
    m.querySelectorAll("[data-vis]").forEach(c => c.addEventListener("change", () => { site.packages[+c.dataset.vis].visible = c.checked; markDirty(); vPackages(m); }));
    m.querySelectorAll("[data-up]").forEach(b => b.addEventListener("click", () => { move(site.packages, +b.dataset.up, -1); markDirty(); vPackages(m); }));
    m.querySelectorAll("[data-down]").forEach(b => b.addEventListener("click", () => { move(site.packages, +b.dataset.down, 1); markDirty(); vPackages(m); }));
    m.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editPackage(+b.dataset.edit)));
    m.querySelectorAll("[data-itin]").forEach(b => b.addEventListener("click", () => editItinerary(site.packages[+b.dataset.itin])));
    $("addPkg").addEventListener("click", () => editPackage(-1));
  }
  function editPackage(i) {
    const isNew = i < 0;
    const p = isNew ? { id: "", name: "", region: "", sub: "", route: "", nights: 4, price: 0, img: "", tags: ["india"], badge: "", sound: "", say: "", means: "", taste: "", take: "", visible: true } : clone(site.packages[i]);
    const soundOpts = `<option value="">No music</option>` + Object.entries(site.sounds).map(([k, s]) => `<option value="${k}" ${p.sound === k ? "selected" : ""}>${esc(s.place)} · ${esc(s.title)}</option>`).join("");
    openDrawer(`
      <div class="drawer-head"><h2 id="drawerTitle">${isNew ? "New package" : "Edit " + esc(p.name)}</h2><button class="icon-btn" id="dClose" aria-label="Close">${I.x}</button></div>
      <form class="drawer-body" id="pkgForm" novalidate>
        <div class="fields">
          <div class="field"><label for="fName">Name</label><input class="input" id="fName" value="${esc(p.name)}" placeholder="Ladakh"></div>
          <div class="field"><label for="fRegion">Destination</label><input class="input" id="fRegion" value="${esc(p.region)}" placeholder="Ladakh, India"></div>
          <div class="field full"><label for="fSub">Highlights line</label><input class="input" id="fSub" value="${esc(p.sub)}" placeholder="Leh, Nubra and Pangong"></div>
          <div class="field full"><label for="fRoute">Route</label><input class="input" id="fRoute" value="${esc(p.route)}" placeholder="2N Leh · 2N Nubra · 2N Pangong"><span class="hint">Shown on the card under the highlights.</span></div>
          <div class="field"><label for="fNights">Nights</label><input class="input" id="fNights" type="number" min="1" value="${p.nights}"></div>
          <div class="field"><label for="fPrice">Price from (₹ per person)</label><input class="input" id="fPrice" type="number" min="0" step="500" value="${p.price}"></div>
          <div class="field"><label for="fCont">Filter (place)</label><select class="select" id="fCont">${["India", "Asia", "Middle East", "Europe", "Africa", "Americas", "Oceania"].map(c => `<option ${(p.continent || (p.tags.includes("india") ? "India" : "Asia")) === c ? "selected" : ""}>${c}</option>`).join("")}</select><span class="hint">Which filter chip it appears under on the homepage.</span></div>
          <div class="field"><label for="fCountry">Country</label><input class="input" id="fCountry" value="${esc(p.country)}" placeholder="Indonesia"><span class="hint">Shown on the card, for example "Indonesia · 6 nights".</span></div>
          <div class="field"><label for="fBooked">Travellers booked</label><input class="input" id="fBooked" type="number" min="0" step="10" value="${esc(p.booked || "")}" placeholder="From your records"><span class="hint">Optional. From 10 up, the card says "Booked by 340+ travellers". Use your real numbers.</span></div>
          <div class="field"><label for="fBadge">Badge</label><input class="input" id="fBadge" value="${esc(p.badge)}" placeholder="Most booked, New…"><span class="hint">Optional. Shown on the photo.</span></div>
          <div class="field"><label for="fSound">Music</label><select class="select" id="fSound">${soundOpts}</select></div>
          <div class="field full"><label>Filters it appears under</label><div class="checks">${TAGS.map(([k, l]) => `<label><input type="checkbox" value="${k}" ${p.tags.includes(k) ? "checked" : ""}>${l}</label>`).join("")}</div></div>
          ${imgField("fImg", p.img)}
          <h3 class="full section-title">Local notes</h3>
          <div class="field"><label for="fSay">Say</label><input class="input" id="fSay" value="${esc(p.say)}" placeholder="Julley"></div>
          <div class="field"><label for="fMeans">Meaning</label><input class="input" id="fMeans" value="${esc(p.means)}" placeholder="hello, thank you and goodbye"></div>
          <div class="field full"><label for="fTaste">Taste</label><input class="input" id="fTaste" value="${esc(p.taste)}"></div>
          <div class="field full"><label for="fTake">Bring home</label><input class="input" id="fTake" value="${esc(p.take)}"></div>
        </div>
        <p class="err" id="pkgErr" role="alert"></p>
      </form>
      <div class="drawer-foot">${isNew ? "<span></span>" : `<button class="btn btn-danger" id="dDelete" type="button">${I.trash} Delete package</button>`}<div style="display:flex;gap:8px"><button class="btn btn-quiet" id="dCancel" type="button">Cancel</button><button class="btn btn-primary" id="dApply" type="button">${isNew ? "Add package" : "Done"}</button></div></div>`, () => {
      bindImg("fImg", v => p.img = v);
      $("dClose").onclick = $("dCancel").onclick = closeDrawer;
      if (!isNew) $("dDelete").onclick = e => confirmBtn(e.currentTarget, () => { site.packages.splice(i, 1); markDirty(); closeDrawer(); vPackages($("main")); toast("Package deleted. Save to keep this change."); });
      $("dApply").onclick = () => {
        const name = $("fName").value.trim(), price = Math.round(+$("fPrice").value), nights = Math.round(+$("fNights").value);
        if (!name) return err("Give the package a name.", "fName");
        if (!(nights >= 1)) return err("Nights must be 1 or more.", "fNights");
        if (!(price > 0)) return err("Add a starting price in rupees.", "fPrice");
        if (!p.img) return err("Add a photo: paste an Unsplash id or link, or upload one.", "fImg");
        Object.assign(p, { name, price, nights, region: $("fRegion").value.trim(), sub: $("fSub").value.trim(), route: $("fRoute").value.trim(), badge: $("fBadge").value.trim(), sound: $("fSound").value, say: $("fSay").value.trim(), means: $("fMeans").value.trim(), taste: $("fTaste").value.trim(), take: $("fTake").value.trim(), continent: $("fCont").value, country: $("fCountry").value.trim(), booked: Math.max(0, Math.round(+$("fBooked").value || 0)), tags: [...document.querySelectorAll("#pkgForm .checks input:checked")].map(c => c.value) });
        if (!p.tags.length) return err("Pick at least one filter, for example India or Abroad.");
        if (isNew) { let id = slug(name); while (site.packages.some(x => x.id === id)) id += "-2"; p.id = id; site.packages.push(p); } else site.packages[i] = p;
        markDirty(); closeDrawer(); vPackages($("main")); toast(isNew ? "Package added. Save to publish it in this browser." : "Package updated.");
      };
      function err(msg, focus) { $("pkgErr").textContent = msg; if (focus) $(focus).focus(); }
    });
  }

  /* =================== hero slides =================== */
  function vSlides(m) {
    const soundOpts = v => `<option value="">No music</option>` + Object.entries(site.sounds).map(([k, s]) => `<option value="${k}" ${v === k ? "selected" : ""}>${esc(s.place)}</option>`).join("");
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Hero slides</h1><p class="muted">The full-screen photos at the top of the homepage. Use wide, calm landscape photos at least 2000px wide. Up to 6 slides.</p></div>
        <button class="btn btn-primary" id="addSlide" ${site.slides.length >= 6 ? "disabled" : ""}>${I.plus} Add slide</button></div>
      ${site.slides.map((s, i) => `
        <div class="card pad" style="display:grid;gap:14px">
          <div class="head"><h3>Slide ${i + 1}</h3><div class="acts"><button class="icon-btn" data-up="${i}" ${i ? "" : "disabled"} aria-label="Move up">${I.up}</button><button class="icon-btn" data-down="${i}" ${i < site.slides.length - 1 ? "" : "disabled"} aria-label="Move down">${I.down}</button><button class="btn btn-danger" data-del="${i}" ${site.slides.length < 2 ? "disabled" : ""}>${I.trash} Remove</button></div></div>
          <div class="fields">
            ${imgField("sImg" + i, s.img)}
            <div class="field"><label for="sName${i}">Place name</label><input class="input" id="sName${i}" value="${esc(s.name)}" data-k="name" data-i="${i}"></div>
            <div class="field"><label for="sCoord${i}">Coordinates</label><input class="input" id="sCoord${i}" value="${esc(s.coord)}" data-k="coord" data-i="${i}"></div>
            <div class="field"><label for="sAlt${i}">Photo description</label><input class="input" id="sAlt${i}" value="${esc(s.alt)}" data-k="alt" data-i="${i}"><span class="hint">For screen readers and search engines.</span></div>
            <div class="field"><label for="sSound${i}">Music</label><select class="select" id="sSound${i}" data-k="sound" data-i="${i}">${soundOpts(s.sound)}</select></div>
          </div></div>`).join("")}`;
    site.slides.forEach((s, i) => bindImg("sImg" + i, v => { s.img = v; markDirty(); }));
    m.querySelectorAll("[data-k]").forEach(el => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => { site.slides[+el.dataset.i][el.dataset.k] = el.value; markDirty(); }));
    m.querySelectorAll("[data-up]").forEach(b => b.addEventListener("click", () => { move(site.slides, +b.dataset.up, -1); markDirty(); vSlides(m); }));
    m.querySelectorAll("[data-down]").forEach(b => b.addEventListener("click", () => { move(site.slides, +b.dataset.down, 1); markDirty(); vSlides(m); }));
    m.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => confirmBtn(b, () => { site.slides.splice(+b.dataset.del, 1); markDirty(); vSlides(m); })));
    $("addSlide").addEventListener("click", () => { site.slides.push({ name: "New place", coord: "", img: "", alt: "", sound: "" }); markDirty(); vSlides(m); });
  }

  /* =================== music =================== */
  let previewing = null;
  Soundscape.onChange(k => { previewing = k; document.querySelectorAll("[data-play]").forEach(b => { const on = b.dataset.play === k; b.innerHTML = (on ? I.stop : I.play) + (on ? " Stop" : " Play"); }); });
  function vSounds(m) {
    const used = k => site.packages.filter(p => p.sound === k).map(p => p.name).concat(site.slides.filter(s => s.sound === k).map(s => "Hero: " + s.name));
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Music</h1><p class="muted">Each place can play a recording. Without one, the site plays its built-in generated sound for that place.</p></div></div>
      <div class="note warn">${I.alert}<span><b>Only upload music you have the rights to.</b> Commercial songs and studio recordings of folk tunes need a licence from their owner. Royalty-free tracks, licensed tracks, or recordings by local musicians you've paid are safe.</span></div>
      <div class="sound-grid">${Object.entries(site.sounds).map(([k, s]) => {
        const kind = !s.file ? "Built-in sound" : s.file.startsWith("idb:") ? "Uploaded file (this browser)" : "Linked file";
        return `<div class="card pad sound">
          <div class="row"><div><span class="label">${esc(s.place)}</span><h3 style="margin-top:2px">${esc(s.title)}</h3></div><span class="pill ${s.file ? "ok" : "mute"}">${kind}</span></div>
          <div class="field"><label for="t_${k}">Track name</label><input class="input" id="t_${k}" value="${esc(s.title)}" data-title="${k}"></div>
          <div class="field"><label for="f_${k}">Audio link</label><input class="input" id="f_${k}" value="${esc(s.file && !s.file.startsWith("idb:") ? s.file : "")}" placeholder="assets/audio/${k}.mp3" data-file="${k}"><span class="hint">A file in the site's assets/audio folder, or a full link.</span></div>
          <div class="row"><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn btn-quiet" style="cursor:pointer">Upload audio<input type="file" accept="audio/*" data-upload="${k}" hidden></label><button class="btn btn-quiet" data-play="${k}">${previewing === k ? I.stop + " Stop" : I.play + " Play"}</button>${s.file ? `<button class="btn btn-danger" data-clear="${k}">Remove file</button>` : ""}</div></div>
          <span class="small muted">Used by: ${used(k).map(esc).join(", ") || "nothing yet"}</span>
        </div>`; }).join("")}</div>`;
    m.querySelectorAll("[data-title]").forEach(el => el.addEventListener("input", () => { site.sounds[el.dataset.title].title = el.value; markDirty(); }));
    m.querySelectorAll("[data-file]").forEach(el => el.addEventListener("change", () => { site.sounds[el.dataset.file].file = el.value.trim(); markDirty(); vSounds(m); }));
    m.querySelectorAll("[data-upload]").forEach(el => el.addEventListener("change", async () => {
      const f = el.files[0], k = el.dataset.upload; if (!f) return;
      if (!/^audio\//.test(f.type)) return toast("Choose an audio file (MP3 or M4A).");
      if (f.size > 15 * 1024 * 1024) return toast("That file is over 15 MB. Export a shorter loop or a lower bitrate MP3.");
      site.sounds[k].file = await SiteData.putAudio(k, f); markDirty(); vSounds(m); toast(`Uploaded for ${site.sounds[k].place}. Save to use it on the site.`);
    }));
    m.querySelectorAll("[data-clear]").forEach(b => b.addEventListener("click", async () => { const k = b.dataset.clear; if (site.sounds[k].file.startsWith("idb:")) await SiteData.deleteAudio(k); site.sounds[k].file = ""; if (previewing === k) Soundscape.stop(); markDirty(); vSounds(m); }));
    m.querySelectorAll("[data-play]").forEach(b => b.addEventListener("click", () => { const k = b.dataset.play; if (Soundscape.key === k) Soundscape.stop(); else Soundscape.play(k); }));
  }

  /* =================== partners =================== */
  function vPartners(m) {
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Partners</h1><p class="muted">Two rails on the homepage: airlines (shown with their logo) and hotels (set in elegant type). Only list partners you actually book or work with.</p></div>
        <button class="btn btn-primary" id="addPartner">${I.plus} Add partner</button></div>
      <div class="card table-wrap"><table><thead><tr><th>Logo</th><th>Name</th><th>Type</th><th>Logo link</th><th></th></tr></thead><tbody>
        ${site.partners.map((p, i) => `<tr>
          <td style="width:110px">${p.logo ? `<img src="${esc(p.logo)}" alt="" style="max-height:30px;max-width:90px;object-fit:contain">` : `<span class="small muted">Name only</span>`}</td>
          <td><input class="input" value="${esc(p.name)}" data-pn="${i}" aria-label="Partner name"></td>
          <td><select class="select" data-ptype="${i}" aria-label="Partner type"><option value="airline" ${(p.type || (p.logo ? "airline" : "hotel")) === "airline" ? "selected" : ""}>Airline</option><option value="hotel" ${(p.type || (p.logo ? "airline" : "hotel")) === "hotel" ? "selected" : ""}>Hotel</option></select></td>
          <td><input class="input" value="${esc(p.logo)}" data-pl="${i}" placeholder="${(p.type || (p.logo ? "airline" : "hotel")) === "hotel" ? "Not needed for hotels" : "https://…/logo.svg"}" aria-label="Logo link"></td>
          <td><div class="acts"><button class="icon-btn" data-up="${i}" ${i ? "" : "disabled"} aria-label="Move up">${I.up}</button><button class="icon-btn" data-down="${i}" ${i < site.partners.length - 1 ? "" : "disabled"} aria-label="Move down">${I.down}</button><button class="icon-btn" data-del="${i}" aria-label="Remove">${I.trash}</button></div></td></tr>`).join("")}
      </tbody></table></div>`;
    m.querySelectorAll("[data-pn]").forEach(el => el.addEventListener("input", () => { site.partners[+el.dataset.pn].name = el.value; markDirty(); }));
    m.querySelectorAll("[data-ptype]").forEach(el => el.addEventListener("change", () => { site.partners[+el.dataset.ptype].type = el.value; markDirty(); vPartners(m); }));
    m.querySelectorAll("[data-pl]").forEach(el => el.addEventListener("change", () => { site.partners[+el.dataset.pl].logo = el.value.trim(); markDirty(); vPartners(m); }));
    m.querySelectorAll("[data-up]").forEach(b => b.addEventListener("click", () => { move(site.partners, +b.dataset.up, -1); markDirty(); vPartners(m); }));
    m.querySelectorAll("[data-down]").forEach(b => b.addEventListener("click", () => { move(site.partners, +b.dataset.down, 1); markDirty(); vPartners(m); }));
    m.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => { site.partners.splice(+b.dataset.del, 1); markDirty(); vPartners(m); }));
    $("addPartner").addEventListener("click", () => { site.partners.push({ name: "New partner", logo: "", type: "hotel" }); markDirty(); vPartners(m); });
  }

  /* =================== itinerary: one per package, saved straight to the live site =================== */
  async function editItinerary(p) {
    if (!p.id) return toast("Save the package first, then add its itinerary.");
    openDrawer(`<div class="drawer-head"><h2 id="drawerTitle">Itinerary · ${esc(p.name)}</h2><button class="icon-btn" id="dClose" aria-label="Close">${I.x}</button></div><div class="drawer-body"><p class="muted">Loading…</p></div>`, () => { $("dClose").onclick = closeDrawer; });
    const d = JSON.parse(JSON.stringify((await SiteData.itinerary(p.id)) || {}));
    const days = (d.days || []).map(x => ({ title: x.title || "", body: x.body || "", img: x.img || "" }));
    const lines = a => (a || []).join("\n"), split = v => v.split("\n").map(x => x.trim()).filter(Boolean);
    const render = () => {
      const want = (+p.nights || 0) + 1;
      $("itDays").innerHTML = days.map((x, k) => `<div class="card pad" style="display:grid;gap:10px">
          <div class="row"><b>Day ${k + 1}</b><div class="acts"><button class="icon-btn" type="button" data-dup="${k}" ${k ? "" : "disabled"} aria-label="Move day up">${I.up}</button><button class="icon-btn" type="button" data-ddown="${k}" ${k < days.length - 1 ? "" : "disabled"} aria-label="Move day down">${I.down}</button><button class="icon-btn" type="button" data-ddel="${k}" aria-label="Remove day ${k + 1}">${I.trash}</button></div></div>
          <div class="field"><label for="dT${k}">Title</label><input class="input" id="dT${k}" data-dk="title" data-di="${k}" value="${esc(x.title)}" placeholder="Arrival in Leh · City tour"></div>
          <div class="field"><label for="dB${k}">What happens</label><textarea class="textarea" id="dB${k}" data-dk="body" data-di="${k}" rows="4">${esc(x.body)}</textarea><span class="hint">Each line becomes a paragraph.</span></div>
          <div class="field"><label for="dI${k}">Photo link</label><input class="input" id="dI${k}" data-dk="img" data-di="${k}" value="${esc(x.img)}" placeholder="Optional. https://…"></div>
        </div>`).join("") || `<p class="muted">No days yet.</p>`;
      $("itDaysNote").innerHTML = days.length && days.length !== want ? `<div class="note warn">${I.alert}<span>${days.length} days here, but the package is ${p.nights} nights (${want} days). Add or remove a day, or change the nights on the package.</span></div>` : "";
      $("itDays").querySelectorAll("[data-dk]").forEach(el => el.addEventListener("input", () => { days[+el.dataset.di][el.dataset.dk] = el.value; }));
      $("itDays").querySelectorAll("[data-dup]").forEach(b => b.onclick = () => { move(days, +b.dataset.dup, -1); render(); });
      $("itDays").querySelectorAll("[data-ddown]").forEach(b => b.onclick = () => { move(days, +b.dataset.ddown, 1); render(); });
      $("itDays").querySelectorAll("[data-ddel]").forEach(b => b.onclick = () => confirmBtn(b, () => { days.splice(+b.dataset.ddel, 1); render(); }));
    };
    if (!$("drawer").classList.contains("open")) return;          // closed while loading
    fillDrawer(`
      <div class="drawer-head"><h2 id="drawerTitle">Itinerary · ${esc(p.name)}</h2><button class="icon-btn" id="dClose" aria-label="Close">${I.x}</button></div>
      <div class="drawer-body">
        <div class="note info">${I.info}<span>${d.edited ? "Edited in the admin. " : d.source ? "Imported from your current website. " : ""}Saving publishes this itinerary to the live site straight away; it doesn't need Publish.</span></div>
        <div class="field"><label for="itOv">Overview</label><textarea class="textarea" id="itOv" rows="5">${esc((d.overview || []).join("\n\n"))}</textarea><span class="hint">Leave a blank line between paragraphs.</span></div>
        <div class="field"><label for="itHl">Highlights</label><textarea class="textarea" id="itHl" rows="4" placeholder="One per line">${esc(lines(d.highlights))}</textarea></div>
        <div class="row"><h3>Day by day</h3><button class="btn btn-quiet" type="button" id="itAdd">${I.plus} Add day</button></div>
        <div id="itDaysNote"></div>
        <div id="itDays" style="display:grid;gap:12px"></div>
        <div class="field"><label for="itInc">Included</label><textarea class="textarea" id="itInc" rows="5" placeholder="One per line">${esc(lines(d.inclusions))}</textarea></div>
        <div class="field"><label for="itExc">Not included</label><textarea class="textarea" id="itExc" rows="5" placeholder="One per line">${esc(lines(d.exclusions))}</textarea></div>
        <div class="field"><label for="itPay">Payment schedule</label><textarea class="textarea" id="itPay" rows="4" placeholder="30 days or more before departure : 30% of total cost">${esc(lines(d.payment))}</textarea><span class="hint">One per line. Write "when : how much" to show it as a row; other lines show as a heading.</span></div>
        <div class="field"><label for="itGal">Gallery photos</label><textarea class="textarea" id="itGal" rows="3" placeholder="One image link per line">${esc(lines(d.gallery))}</textarea><span class="hint">Shown next to the package photo at the top. Up to 4 are shown.</span></div>
        <p class="err" id="itErr" role="alert"></p>
      </div>
      <div class="drawer-foot">${d.edited && d.source ? `<button class="btn btn-danger" type="button" id="itReset">Restore original</button>` : "<span></span>"}<div style="display:flex;gap:8px"><a class="btn btn-quiet" href="index.html?trip=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">View</a><button class="btn btn-primary" type="button" id="itSave">Save to live site</button></div></div>`, () => {
      $("dClose").onclick = closeDrawer;
      render();
      $("itAdd").onclick = () => { days.push({ title: "", body: "", img: "" }); render(); $(`dT${days.length - 1}`).focus(); };
      $("itSave").onclick = async e => {
        const b = e.currentTarget; $("itErr").textContent = "";
        const out = { source: d.source || "", overview: $("itOv").value.split(/\n\s*\n/).map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean), highlights: split($("itHl").value),
          days: days.map(x => ({ title: x.title.trim(), body: x.body.trim(), img: x.img.trim() })).filter(x => x.title || x.body),
          inclusions: split($("itInc").value), exclusions: split($("itExc").value), payment: split($("itPay").value), gallery: split($("itGal").value) };
        if (out.days.some(x => !x.title)) return $("itErr").textContent = "Every day needs a title.";
        b.disabled = true; b.textContent = "Saving…";
        try { await SiteData.saveItinerary(p.id, out); toast(`Itinerary for ${p.name} is live.`); closeDrawer(); }
        catch (err) { $("itErr").textContent = err.code === "permission-denied" ? "This account can't save itineraries. Check it's listed in the admin collection." : err.message; b.disabled = false; b.textContent = "Save to live site"; }
      };
      const r = $("itReset"); if (r) r.onclick = ev => confirmBtn(ev.currentTarget, async () => {
        try { await SiteData.resetItinerary(p.id); toast("Original itinerary restored."); closeDrawer(); } catch (err) { $("itErr").textContent = err.message; }
      });
    });
  }

  /* =================== popular searches =================== */
  function vSearch(m) {
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Popular searches</h1><p class="muted">Quick searches shown when someone opens search. Write them the way travellers think: who's going, the mood, or a budget like "under ₹20,000".</p></div></div>
      <div class="card pad" style="display:grid;gap:14px">
        <div class="chips">${site.popular.map((q, i) => `<span class="chip">${esc(q)}<button data-del="${i}" aria-label="Remove ${esc(q)}">${I.x}</button></span>`).join("") || `<span class="muted">No popular searches yet.</span>`}</div>
        <form id="addQ" style="display:flex;gap:8px;flex-wrap:wrap" novalidate><input class="input" id="qNew" placeholder="e.g. Kerala with parents" style="flex:1;min-width:200px"><button class="btn btn-primary" type="submit">${I.plus} Add</button></form>
      </div>`;
    m.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => { site.popular.splice(+b.dataset.del, 1); markDirty(); vSearch(m); }));
    $("addQ").addEventListener("submit", e => { e.preventDefault(); const v = $("qNew").value.trim(); if (!v) return; site.popular.push(v); markDirty(); vSearch(m); $("qNew").focus(); });
  }

  /* =================== policies =================== */
  /* =================== office address =================== */
  async function vOffice(m) {
    const a = (site.contact.address && site.contact.address.street ? site.contact.address : await fetch("data/office.json", { cache: "no-store" }).then(r => r.json()).catch(() => ({})));
    if (tab !== "office") return;
    const field = (k, label, ph) => `<div class="field"><label for="o_${k}">${label}</label><input class="input" id="o_${k}" data-o="${k}" value="${esc(a[k] || "")}" placeholder="${ph}"></div>`;
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Office address</h1><p class="muted">Shown in the website's questions section, the policies page and every journey page, and given to Google. Change it here, then press Publish.</p></div></div>
      <div class="card pad" style="display:grid;gap:16px">
        <div class="form-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
          ${field("street", "Building and area", "e.g. Shree Ram South Court, Jagatpura")}${field("city", "City", "e.g. Jaipur")}${field("region", "State", "e.g. Rajasthan")}${field("pin", "PIN code", "6 digits")}
        </div>
        <span class="hint">The website updates within about 15 minutes of publishing. Update your Google, Justdial and TripClap listings to the same address.</span>
      </div>`;
    m.querySelectorAll("[data-o]").forEach(inp => inp.addEventListener("input", () => {
      const v = {}; m.querySelectorAll("[data-o]").forEach(x => { v[x.dataset.o] = x.value.trim(); });
      if (v.street) site.contact.address = v; else delete site.contact.address;
      markDirty();
    }));
  }

  /* =================== google rating =================== */
  function vReviews(m) {
    const g = site.googleRating || {};
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Reviews</h1><p class="muted">The Google rating shown under the reviews on the website and on every journey page. Look at your Google listing (search The Wanderlust Explorers) and type the same numbers here, then press Publish.</p></div>
        <a class="btn btn-quiet" href="index.html#voices" target="_blank" rel="noopener">View on site</a></div>
      <div class="card pad" style="display:grid;gap:16px">
        <div class="form-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
          <div class="field"><label for="gVal">Star rating</label><input class="input" id="gVal" type="number" min="1" max="5" step="0.1" value="${esc(g.value ?? "")}" placeholder="e.g. 4.8"></div>
          <div class="field"><label for="gCnt">Number of Google reviews</label><input class="input" id="gCnt" type="number" min="1" step="1" value="${esc(g.count ?? "")}" placeholder="e.g. 88"></div>
        </div>
        <p class="muted" id="gPrev"></p>
        <span class="hint">The website updates within about 15 minutes of publishing. Leave both empty to keep the numbers already on the site.</span>
      </div>`;
    const prev = () => { const v = +$("gVal").value, c = +$("gCnt").value; $("gPrev").textContent = v > 0 && c > 0 ? `The site will say: “Rated ${v.toFixed(1)} on Google from ${Math.round(c)} reviews.”` : ""; };
    const save = () => { const v = +$("gVal").value, c = +$("gCnt").value; if (v > 0 && v <= 5 && c > 0) site.googleRating = { value: Math.round(v * 10) / 10, count: Math.round(c) }; else delete site.googleRating; prev(); markDirty(); };
    $("gVal").addEventListener("input", save); $("gCnt").addEventListener("input", save); prev();
  }

  let legalKey = "terms";
  function vLegal(m) {
    const L = site.legal || (site.legal = {}), keys = Object.keys(L);
    if (!L[legalKey]) legalKey = keys[0];
    const d = L[legalKey];
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Policies</h1><p class="muted">Shown on the website's policies page and linked from the footer. Copied from your current site; edit them here.</p></div>
        <a class="btn btn-quiet" href="policies.html#${esc(legalKey)}" target="_blank" rel="noopener">View on site</a></div>
      <div class="chips" role="tablist" aria-label="Policy">${keys.map(k => `<button class="chip" role="tab" data-lk="${k}" aria-selected="${k === legalKey}">${esc(L[k].title)}</button>`).join("")}</div>
      <div class="card pad" style="display:grid;gap:16px">
        <div class="form-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
          <div class="field"><label for="lTitle">Title</label><input class="input" id="lTitle" value="${esc(d.title)}"></div>
          <div class="field"><label for="lUpdated">Last updated</label><input class="input" id="lUpdated" value="${esc(d.updated)}" placeholder="e.g. 23 October 2026"><span class="hint">Optional. Shown under the title.</span></div>
        </div>
        <div class="field"><label for="lBody">Text</label><textarea class="textarea" id="lBody" rows="22" style="font-size:.92rem;line-height:1.6">${esc(d.body)}</textarea>
          <span class="hint">Start a line with <b>## </b> for a heading and <b>- </b> for a bullet point. Every other line is a paragraph. Emails and 10-digit phone numbers become links.</span></div>
      </div>`;
    m.querySelectorAll("[data-lk]").forEach(b => b.addEventListener("click", () => { legalKey = b.dataset.lk; vLegal(m); }));
    $("lTitle").addEventListener("input", e => { d.title = e.target.value; markDirty(); });
    $("lUpdated").addEventListener("input", e => { d.updated = e.target.value; markDirty(); });
    $("lBody").addEventListener("input", e => { d.body = e.target.value; markDirty(); });
  }

  /* =================== enquiries =================== */
  let enqFilter = "all", enqs = [];
  async function loadEnquiries() { try { enqs = await SiteData.listEnquiries(); } catch (e) { toast("Couldn't load enquiries: " + e.message); } counts(); return enqs; }
  async function vEnquiries(m) {
    m.innerHTML = `<div class="card empty">Loading enquiries…</div>`;
    const all = await loadEnquiries(), list = all.filter(e => enqFilter === "all" || e.status === enqFilter);
    const n = s => all.filter(e => e.status === s).length;
    const ST = [["new", "New"], ["contacted", "Contacted"], ["booked", "Booked"], ["closed", "Closed"]];
    const when = iso => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Enquiries</h1><p class="muted">Every "Enquire now" sent from the site, newest first.</p></div>
        <div style="display:flex;gap:8px"><button class="btn btn-quiet" id="csv" ${all.length ? "" : "disabled"}>${I.down2} Export CSV</button></div></div>
      <div class="stats">${[["all", "All", all.length], ...ST.map(([k, l]) => [k, l, n(k)])].slice(0, 4).map(([k, l, c]) => `<button class="card stat" data-f="${k}" style="text-align:left;${enqFilter === k ? "box-shadow:inset 0 0 0 2px var(--teal)" : ""}"><span class="label">${l}</span><b>${c}</b></button>`).join("")}</div>
      ${list.length ? `<div class="card table-wrap"><table><thead><tr><th>Received</th><th>Trip</th><th>Traveller</th><th class="hide-sm">When · Who</th><th>Status</th><th></th></tr></thead><tbody>
        ${list.map(e => `<tr><td class="small num" style="white-space:nowrap">${when(e.at)}</td><td class="cell-main"><b>${esc(e.trip)}</b>${e.message ? `<span>${esc(e.message)}</span>` : ""}</td>
          <td class="cell-main"><b>${esc(e.name)}</b><span><a href="tel:${esc(e.phone.replace(/\s/g, ""))}">${esc(e.phone)}</a>${e.email ? ` · ${esc(e.email)}` : ""}</span></td>
          <td class="hide-sm small">${esc(e.month)} · ${esc(e.travellers)}${e.from || e.hotel || e.budget ? `<br><span class="muted">${[e.from && "From " + e.from, e.hotel, e.budget && "Budget " + e.budget].filter(Boolean).map(esc).join(" · ")}</span>` : ""}</td>
          <td><select class="select" data-st="${e.id}" style="min-width:130px">${ST.map(([k, l]) => `<option value="${k}" ${e.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></td>
          <td><a class="btn btn-quiet" href="https://wa.me/${esc(e.phone.replace(/\D/g, ""))}?text=${encodeURIComponent(`Hi ${e.name.split(" ")[0]}, thanks for your enquiry about ${e.trip}. `)}" target="_blank" rel="noopener">Reply</a></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="card empty">${all.length ? "No enquiries with this status." : "No enquiries yet. They appear here when someone taps Enquire now on the site."}</div>`}`;
    m.querySelectorAll("[data-f]").forEach(b => b.addEventListener("click", () => { enqFilter = b.dataset.f; vEnquiries(m); }));
    m.querySelectorAll("[data-st]").forEach(s => s.addEventListener("change", () => { const e = enqs.find(x => x.id === s.dataset.st); SiteData.updateEnquiry(s.dataset.st, { status: s.value }).then(() => { if (e) e.status = s.value; counts(); toast("Status updated."); }, err => toast("Couldn't update: " + err.message)); }));
    const csv = $("csv"); if (csv) csv.addEventListener("click", () => {
      const rows = [["Received", "Trip", "Name", "Phone", "Email", "When", "Travellers", "Leaving from", "Hotel", "Budget per person", "Message", "Status"], ...all.map(e => [e.at, e.trip, e.name, e.phone, e.email, e.month, e.travellers, e.from, e.hotel, e.budget, e.message, e.status])];
      const text = rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = `wanderlust-enquiries-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    });
  }

  /* =================== publish =================== */
  function vPublish(m) {
    const when = SiteData.isLive() ? "Visitors see the content you last published." : "Nothing published yet: visitors see the content bundled with the site.";
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Publish</h1><p class="muted">${when}</p></div></div>
      <div class="card pad" style="display:grid;gap:10px"><h3>1. Save changes</h3><p class="muted">Saves your edits in this browser so you can check them on the site here first. Visitors don't see them yet.</p><button class="btn btn-quiet" id="pSave" style="justify-self:start">Save changes</button></div>
      <div class="card pad" style="display:grid;gap:10px"><h3>2. Publish to the live site</h3><p class="muted">Everyone sees the new content on their next visit. Publishing also recounts the real enquiries per journey from the last 30 days; a journey with 3 or more shows it on its card. Music uploaded in this browser isn't published; put music files in <b>assets/audio/</b> and use the link field.</p><button class="btn btn-primary" id="pPublish" style="justify-self:start">Publish now</button></div>
      <div class="card pad" style="display:grid;gap:10px"><h3>Backup</h3><p class="muted">Downloads <b>site.js</b> with all your content. Replacing <b>data/site.js</b> in the code with it updates the built-in copy the site falls back to.</p><button class="btn btn-quiet" id="pDownload" style="justify-self:start">${I.down2} Download site.js</button></div>
      <div class="card pad" style="display:grid;gap:10px"><h3>Discard changes</h3><p class="muted">Throws away everything saved in this browser and goes back to the published content.</p><button class="btn btn-danger" id="pReset" style="justify-self:start">${I.trash} Discard and reload published content</button></div>`;
    $("pSave").onclick = save;
    $("pPublish").onclick = async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = "Publishing…";
      try {
        const since = new Date(Date.now() - 30 * 864e5).toISOString(), tally = {};
        (await loadEnquiries()).filter(x => x.at >= since && x.tripId && x.tripId !== "custom").forEach(x => tally[x.tripId] = (tally[x.tripId] || 0) + 1);
        site.stats = { enquiries30: tally, countedAt: new Date().toISOString() };
        await SiteData.publish(site); dirty = false; $("status").classList.remove("dirty"); $("statusText").textContent = "Published"; toast("Published. Visitors see it on their next visit."); vPublish(m); }
      catch (err) { toast(err.code === "permission-denied" ? "This account can't publish. Check it's listed in the admin collection in Firestore." : err.message); b.disabled = false; b.textContent = "Publish now"; }
    };
    $("pDownload").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([SiteData.publishedFile(site)], { type: "text/javascript" })); a.download = "site.js"; a.click(); toast("site.js downloaded."); };
    $("pReset").onclick = e => confirmBtn(e.currentTarget, () => { SiteData.clearDraft(); site = SiteData.published(); window.SITE = site; dirty = false; $("status").classList.remove("dirty"); $("statusText").textContent = "Showing published content"; counts(); toast("Changes discarded."); vPublish(m); });
  }

  /* =================== customers: profiles, wallet credits, trips and visas =================== */
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const plusMonths = n => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };
  const fmtDate = d => d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
  const VISA_STEPS = ["Documents received", "Checked by our team", "Submitted", "Approved"];
  const TRIP_ST = [["confirmed", "Confirmed"], ["payment-due", "Balance due"], ["completed", "Completed"]];
  let custQ = "";
  async function vCustomers(m) {
    m.innerHTML = `<div class="card empty">Loading customers…</div>`;
    let users = [];
    try { users = (await fdb.collection("users").orderBy("createdAt", "desc").limit(500).get()).docs.map(d => ({ uid: d.id, ...d.data() })); }
    catch (err) { m.innerHTML = `<div class="card empty">Couldn't load customers: ${esc(err.message)}</div>`; return; }
    const render = () => {
      const q = custQ.toLowerCase(), list = users.filter(u => !q || [u.name, u.email, u.phone, u.city].join(" ").toLowerCase().includes(q));
      $("custRows").innerHTML = list.map(u => `<tr><td class="cell-main"><b>${esc(u.name)}</b><span>${esc(u.email)}</span></td><td class="hide-sm">${esc(u.phone) || '<span class="muted">Not added</span>'}</td><td class="hide-sm small">${esc(fmtDate((u.createdAt || "").slice(0, 10)))}</td><td><button class="btn btn-quiet" data-cust="${u.uid}">Open</button></td></tr>`).join("")
        || `<tr><td colspan="4" class="muted">${users.length ? "No customer matches that search." : "No customers yet. They appear here after they sign in on the account page."}</td></tr>`;
      $("custRows").querySelectorAll("[data-cust]").forEach(b => b.addEventListener("click", () => openCustomer(users.find(u => u.uid === b.dataset.cust))));
    };
    m.innerHTML = `
      <div class="head"><div style="display:grid;gap:6px"><h1>Customers</h1><p class="muted">Everyone who has signed in. Open a customer to add wallet credit, trips and visa updates; they see them in their account straight away.</p></div></div>
      <input class="input" id="custQ" placeholder="Search by name, email, phone or city" value="${esc(custQ)}" style="max-width:420px">
      <div class="card table-wrap"><table><thead><tr><th>Customer</th><th class="hide-sm">Phone</th><th class="hide-sm">Joined</th><th></th></tr></thead><tbody id="custRows"></tbody></table></div>`;
    $("custQ").addEventListener("input", e => { custQ = e.target.value; render(); });
    render();
  }

  async function openCustomer(u) {
    const ref = fdb.collection("users").doc(u.uid);
    const [w, t, v] = await Promise.all(["wallet", "trips", "visas"].map(c => ref.collection(c).get().then(s => s.docs.map(d => ({ id: d.id, ...d.data() })))));
    w.sort((a, b) => String(b.date).localeCompare(String(a.date))); t.sort((a, b) => String(b.start).localeCompare(String(a.start)));
    const now = todayISO(), bal = Math.max(0, w.filter(e => e.kind === "credit" && (!e.expires || e.expires >= now)).reduce((s, e) => s + Number(e.amount), 0) - w.filter(e => e.kind === "debit").reduce((s, e) => s + Number(e.amount), 0));
    const del = (c, id) => `<button class="icon-btn" data-del="${c}/${id}" aria-label="Delete">${I.trash}</button>`;
    openDrawer(`
      <div class="drawer-head"><h2 id="drawerTitle">${esc(u.name)}</h2><button class="icon-btn" id="dClose" aria-label="Close">${I.x}</button></div>
      <div class="drawer-body">
        <p class="small muted">${esc(u.email)}${u.phone ? " · " + esc(u.phone) : ""}${u.city ? " · " + esc(u.city) : ""}${u.referralCode ? " · Referral code " + esc(u.referralCode) : ""}</p>

        <section class="card pad" style="display:grid;gap:12px">
          <div class="row"><h3>Wallet</h3><b class="num" style="font-size:1.3rem">${cr(bal)}</b></div>
          ${w.length ? `<table><tbody>${w.map(e => `<tr><td class="cell-main"><b>${esc(e.source)}</b><span>${esc(fmtDate(e.date))}${e.expires ? " · expires " + esc(fmtDate(e.expires)) : ""}</span></td><td class="num" style="white-space:nowrap;color:${e.kind === "debit" ? "var(--bad)" : "var(--teal-ink)"}">${e.kind === "debit" ? "−" : "+"}${cr(e.amount)}</td><td>${del("wallet", e.id)}</td></tr>`).join("")}</tbody></table>` : `<p class="small muted">No wallet entries yet.</p>`}
          <form id="wForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;align-items:end" novalidate>
            <div class="field"><label for="wKind">Type</label><select class="select" id="wKind"><option value="credit">Credit</option><option value="debit">Debit (used)</option></select></div>
            <div class="field"><label for="wAmt">Credits</label><input class="input" id="wAmt" type="number" min="1" step="1"></div>
            <div class="field"><label for="wExp">Expires</label><input class="input" id="wExp" type="date" value="${plusMonths(12)}"></div>
            <div class="field" style="grid-column:1/-1"><label for="wSrc">Reason</label><input class="input" id="wSrc" placeholder="Cashback · Bali Honeymoon, Referral, Festive offer…"></div>
            <button class="btn btn-primary" type="submit" style="justify-self:start">${I.plus} Add entry</button>
          </form>
        </section>

        <section class="card pad" style="display:grid;gap:12px">
          <h3>Trips</h3>
          ${t.length ? `<table><tbody>${t.map(x => `<tr><td class="cell-main"><b>${esc(x.title)}</b><span>${esc(x.id)} · ${esc(fmtDate(x.start))} – ${esc(fmtDate(x.end))}</span></td><td><select class="select" data-tst="${x.id}" style="min-width:130px">${TRIP_ST.map(([k, l]) => `<option value="${k}" ${x.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></td><td>${del("trips", x.id)}</td></tr>`).join("")}</tbody></table>` : `<p class="small muted">No trips yet.</p>`}
          <form id="tForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;align-items:end" novalidate>
            <div class="field" style="grid-column:1/-1"><label for="tTitle">Trip name</label><input class="input" id="tTitle" placeholder="Bali Honeymoon"></div>
            <div class="field" style="grid-column:1/-1"><label for="tPlace">Places</label><input class="input" id="tPlace" placeholder="Ubud and Uluwatu, Indonesia"></div>
            <div class="field"><label for="tStart">Starts</label><input class="input" id="tStart" type="date"></div>
            <div class="field"><label for="tEnd">Ends</label><input class="input" id="tEnd" type="date"></div>
            <div class="field"><label for="tPax">Travellers</label><input class="input" id="tPax" type="number" min="1" value="2"></div>
            <div class="field"><label for="tTotal">Total (₹)</label><input class="input" id="tTotal" type="number" min="0" step="500"></div>
            <div class="field"><label for="tPaid">Paid (₹)</label><input class="input" id="tPaid" type="number" min="0" step="500"></div>
            <div class="field"><label for="tImg">Photo</label><input class="input" id="tImg" placeholder="Unsplash id or link"></div>
            <div class="field" style="grid-column:1/-1"><label for="tItems">Itinerary, one per line</label><textarea class="textarea" id="tItems" placeholder="flight | DEL → DPS · IndiGo 6E 1603 | Day 1 · 22:40&#10;hotel | Ubud jungle villa | Nights 1–3"></textarea><span class="hint">Type | what | when. Types: flight, hotel, train, transfer.</span></div>
            <button class="btn btn-primary" type="submit" style="justify-self:start">${I.plus} Add trip</button>
          </form>
        </section>

        <section class="card pad" style="display:grid;gap:12px">
          <h3>Visas</h3>
          ${v.length ? `<table><tbody>${v.map(x => `<tr><td class="cell-main"><b>${esc(x.country)} · ${esc(x.applicant)}</b><span>${esc(x.note || "")}</span></td><td><select class="select" data-vst="${x.id}" style="min-width:150px">${VISA_STEPS.map((l, i) => `<option value="${i + 1}" ${Number(x.step) === i + 1 ? "selected" : ""}>${l}</option>`).join("")}</select></td><td>${del("visas", x.id)}</td></tr>`).join("")}</tbody></table>` : `<p class="small muted">No visa applications yet.</p>`}
          <form id="vForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;align-items:end" novalidate>
            <div class="field"><label for="vCountry">Country</label><input class="input" id="vCountry" placeholder="Indonesia"></div>
            <div class="field"><label for="vType">Visa type</label><input class="input" id="vType" placeholder="e-Visa on Arrival"></div>
            <div class="field"><label for="vApp">Applicant</label><input class="input" id="vApp" value="${esc(u.name)}"></div>
            <div class="field" style="grid-column:1/-1"><label for="vNote">Note for the customer</label><input class="input" id="vNote" placeholder="Start with &quot;Please&quot; when they need to do something; it's flagged in their account."></div>
            <button class="btn btn-primary" type="submit" style="justify-self:start">${I.plus} Add visa</button>
          </form>
        </section>
        <p class="err" id="cErr" role="alert"></p>
      </div>`, () => {
      $("dClose").onclick = closeDrawer;
      const fail = err => { $("cErr").textContent = err.code === "permission-denied" ? "This account can't change customer data." : err.message; };
      const done = msg => { toast(msg); openCustomer(u); };
      const num = id => Math.round(Number($(id).value) || 0);
      $("wKind").onchange = () => { $("wExp").disabled = $("wKind").value === "debit"; };
      $("wForm").addEventListener("submit", e => {
        e.preventDefault(); const amount = num("wAmt"), source = $("wSrc").value.trim(), kind = $("wKind").value;
        if (amount < 1) return $("cErr").textContent = "Enter how many credits.";
        if (!source) return $("cErr").textContent = "Add a reason. The customer sees it in their wallet.";
        if (kind === "debit" && amount > bal) return $("cErr").textContent = `That's more than the balance of ${cr(bal)}.`;
        const entry = { kind, amount, source, date: todayISO(), by: auth.currentUser.email }; if (kind === "credit" && $("wExp").value) entry.expires = $("wExp").value;
        ref.collection("wallet").add(entry).then(() => done(kind === "credit" ? `${cr(amount)} added to ${u.name.split(" ")[0]}'s wallet.` : `${cr(amount)} deducted.`), fail);
      });
      $("tForm").addEventListener("submit", e => {
        e.preventDefault(); const title = $("tTitle").value.trim(), start = $("tStart").value, end = $("tEnd").value;
        if (!title || !start || !end) return $("cErr").textContent = "A trip needs a name, a start date and an end date.";
        if (end < start) return $("cErr").textContent = "The trip ends before it starts. Check the dates.";
        const total = num("tTotal"), paid = num("tPaid");
        const items = $("tItems").value.split("\n").map(l => l.split("|").map(x => x.trim())).filter(x => x[0]).map(([type, label, when]) => label ? { type: type.toLowerCase(), label, when: when || "" } : { type: "info", label: type, when: "" });
        const id = "WLE-" + Date.now().toString().slice(-5);
        ref.collection("trips").doc(id).set({ title, place: $("tPlace").value.trim(), start, end, travellers: num("tPax") || 1, total, paid, status: paid >= total ? "confirmed" : "payment-due", img: $("tImg").value.trim(), items })
          .then(() => done(`Trip ${id} added.`), fail);
      });
      $("vForm").addEventListener("submit", e => {
        e.preventDefault(); const country = $("vCountry").value.trim();
        if (!country) return $("cErr").textContent = "Add the visa country.";
        ref.collection("visas").add({ country, type: $("vType").value.trim(), applicant: $("vApp").value.trim() || u.name, step: 1, steps: VISA_STEPS, updated: todayISO(), note: $("vNote").value.trim() }).then(() => done("Visa application added."), fail);
      });
      $("drawerPanel").querySelectorAll("[data-tst]").forEach(sel => sel.addEventListener("change", () => ref.collection("trips").doc(sel.dataset.tst).update({ status: sel.value }).then(() => toast("Trip status updated."), fail)));
      $("drawerPanel").querySelectorAll("[data-vst]").forEach(sel => sel.addEventListener("change", () => ref.collection("visas").doc(sel.dataset.vst).update({ step: Number(sel.value), updated: todayISO() }).then(() => toast("Visa status updated."), fail)));
      $("drawerPanel").querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => confirmBtn(b, () => { const [c, id] = b.dataset.del.split("/"); ref.collection(c).doc(id).delete().then(() => done("Deleted."), fail); })));
    });
  }

  $("email").focus();
});

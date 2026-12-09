import { createContext, useCallback, useContext, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { api, apiClient, clearSession, download, list, saveSession } from "./api";
import { getInitialLanguage, translate, type MessageKey } from "./i18n";
import type { Language, NotificationItem, Profile, Property } from "./types";

type AppContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  profile: Profile | null;
  setProfile: (profile: Profile | null) => void;
  t: (key: MessageKey) => string;
};

const AppContext = createContext<AppContextValue | null>(null);

function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("App context is unavailable");
  return context;
}

function App() {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [profile, setProfile] = useState<Profile | null>(null);
  const setLanguage = useCallback((value: Language) => {
    localStorage.setItem("ethio-home-language", value);
    setLanguageState(value);
  }, []);

  useEffect(() => {
    if (!sessionStorage.getItem("ethio-home-access")) return;
    void apiClient.profile().then(setProfile).catch(() => {
      clearSession();
      setProfile(null);
    });
  }, []);

  const value = useMemo(() => ({
    language, setLanguage, profile, setProfile,
    t: (key: MessageKey) => translate(language, key),
  }), [language, setLanguage, profile]);

  return (
    <AppContext.Provider value={value}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="auth" element={<AuthPage />} />
          <Route path="properties/:id" element={<PropertyPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="new-listing" element={<ListingForm />} />
          <Route path="favorites" element={<FavoritesPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="help" element={<StaticPage page="help" />} />
          <Route path="privacy" element={<StaticPage page="privacy" />} />
          <Route path="terms" element={<StaticPage page="terms" />} />
          <Route path="moderation" element={<ModerationPage />} />
          <Route path="*" element={<HomePage />} />
        </Route>
      </Routes>
    </AppContext.Provider>
  );
}

function Layout() {
  const { t, language, setLanguage, profile, setProfile } = useApp();
  const navigate = useNavigate();
  const [languageError, setLanguageError] = useState("");
  const logout = () => {
    clearSession();
    setProfile(null);
    navigate("/");
  };
  return (
    <>
      <header className="topbar">
        <Link className="brand" to="/"><span className="brand-mark">E</span>{t("brand")}</Link>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/">{t("home")}</NavLink>
          {profile && <NavLink to="/dashboard">{t("dashboard")}</NavLink>}
          {profile && <NavLink to="/favorites">{t("favorites")}</NavLink>}
          {profile && <NavLink to="/notifications">{t("notifications")}</NavLink>}
        </nav>
        <div className="nav-actions">
          <select aria-label={t("language")} value={language} onChange={(event) => {
            const next = event.target.value as Language;
            setLanguage(next);
            if (profile) void api("/profile/", { method: "PATCH", body: JSON.stringify({ preferred_language: next }) })
              .then(() => setLanguageError(""))
              .catch((reason: unknown) => setLanguageError(reason instanceof Error ? reason.message : t("requestFailed")));
          }}>
            <option value="en">EN</option><option value="am">አማ</option>
          </select>
          {profile ? <>
            <Link className="avatar-link" to="/profile">{profile.first_name || profile.username}</Link>
            <button className="button button-quiet" onClick={logout}>{t("signOut")}</button>
          </> : <Link className="button button-dark" to="/auth">{t("signIn")}</Link>}
        </div>
      </header>
      {languageError && <div className="page"><StatusMessage message={languageError} error /></div>}
      <main className="page"><Outlet /></main>
      <footer className="footer">
        <Link to="/help">{t("help")}</Link><Link to="/privacy">{t("privacy")}</Link>
        <Link to="/terms">{t("terms")}</Link><span>{t("footer")}</span>
      </footer>
    </>
  );
}

function StatusMessage({ message, error = false }: { message: string; error?: boolean }) {
  if (!message) return null;
  return <div className={error ? "notice notice-error" : "notice"} role={error ? "alert" : "status"}>{message}</div>;
}

function useRequireUser() {
  const { profile, t } = useApp();
  const navigate = useNavigate();
  useEffect(() => {
    if (!profile && !sessionStorage.getItem("ethio-home-access")) navigate("/auth");
  }, [profile, navigate]);
  return { profile, t };
}

function HomePage() {
  const { t } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [properties, setProperties] = useState<Property[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(searchParams.get("search") || "");
  const [city, setCity] = useState(searchParams.get("location__city") || "");
  const [type, setType] = useState(searchParams.get("listing_type") || "");
  const [kind, setKind] = useState(searchParams.get("kind") || "");
  const [min, setMin] = useState(searchParams.get("min_price") || "");
  const [max, setMax] = useState(searchParams.get("max_price") || "");

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("search", query.trim());
      if (city.trim()) params.set("location__city", city.trim());
      if (type) params.set("listing_type", type);
      if (kind) params.set("kind", kind);
      if (min) params.set("min_price", min);
      if (max) params.set("max_price", max);
      const data = await apiClient.properties(`?${params.toString()}`);
      setProperties(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("requestFailed"));
    } finally {
      setBusy(false);
    }
  }, [query, city, type, kind, min, max, t]);

  useEffect(() => { void load(); }, [load]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query) params.set("search", query);
    if (city) params.set("location__city", city);
    if (type) params.set("listing_type", type);
    if (kind) params.set("kind", kind);
    if (min) params.set("min_price", min);
    if (max) params.set("max_price", max);
    setSearchParams(params);
    void load();
  };

  return (
    <>
      <section className="hero">
        <div className="hero-copy"><span className="eyebrow">{t("tagline")}</span>
          <h1>{t("searchTitle")}</h1><p>{t("searchSubtitle")}</p></div>
        <div className="hero-orbit"><div className="orbit-home">⌂</div><span className="orbit-dot dot-one" /><span className="orbit-dot dot-two" /></div>
      </section>
      <form className="filter-panel" onSubmit={submit}>
        <label className="search-field"><span>{t("search")}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchTitle")} /></label>
        <label><span>{t("city")}</span><input value={city} onChange={(event) => setCity(event.target.value)} placeholder={t("allCities")} /></label>
        <label><span>{t("listingType")}</span><select value={type} onChange={(event) => setType(event.target.value)}><option value="">{t("any")}</option><option value="rent">{t("rent")}</option><option value="sale">{t("sale")}</option></select></label>
        <label><span>{t("propertyType")}</span><select value={kind} onChange={(event) => setKind(event.target.value)}><option value="">{t("allTypes")}</option>{(["house", "apartment", "villa", "commercial", "land"] as const).map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
        <label><span>{t("minimumPrice")}</span><input type="number" min="0" value={min} onChange={(event) => setMin(event.target.value)} /></label>
        <label><span>{t("maximumPrice")}</span><input type="number" min="0" value={max} onChange={(event) => setMax(event.target.value)} /></label>
        <button className="button button-accent filter-submit" type="submit">{t("applyFilters")}</button>
      </form>
      <section className="content-section">
        <div className="section-heading"><div><span className="eyebrow">{t("brand")}</span><h2>{t("availableHomes")}</h2></div><span className="result-count">{properties.length}</span></div>
        <StatusMessage message={error} error />
        {busy ? <p className="muted">{t("loading")}</p> : properties.length ? <div className="property-grid">{properties.map((property) => <PropertyCard key={property.id} property={property} />)}</div> : <div className="empty-state"><span>⌂</span><p>{t("noHomes")}</p></div>}
      </section>
    </>
  );
}

function PropertyCard({ property, onUpdate }: { property: Property; onUpdate?: (property: Property) => void }) {
  const { t, profile } = useApp();
  const [saved, setSaved] = useState(property.is_favorite);
  const [error, setError] = useState("");
  const toggle = async () => {
    if (!profile) { window.location.assign("/auth"); return; }
    try {
      if (saved) {
        const favorites = await list<{ id: number; property: number }>("/favorites/");
        const favorite = favorites.find((item) => item.property === property.id);
        if (favorite) await api(`/favorites/${favorite.id}/`, { method: "DELETE" });
      } else {
        await api("/favorites/", { method: "POST", body: JSON.stringify({ property: property.id }) });
      }
      setSaved(!saved);
      onUpdate?.({ ...property, is_favorite: !saved });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("requestFailed"));
    }
  };
  const photo = property.images[0]?.image;
  return (
    <article className="property-card">
      <div className="card-photo">
        {photo ? <img src={photo} alt={property.images[0]?.alt_text || property.title} /> : <div className="photo-placeholder">⌂</div>}
        <span className="listing-badge">{property.listing_type === "rent" ? t("rent") : t("sale")}</span>
        <button className={`save-toggle ${saved ? "saved" : ""}`} onClick={() => void toggle()} aria-label={saved ? t("removeSaved") : t("save")}>{saved ? "♥" : "♡"}</button>
      </div>
      <div className="card-body">
        <div className="price">{Number(property.price_etb).toLocaleString()} <small>ETB {property.listing_type === "rent" ? t("perMonth") : ""}</small></div>
        <h3><Link to={`/properties/${property.id}`}>{property.title}</Link></h3>
        <p className="location-line">{property.location.neighborhood ? `${property.location.neighborhood}, ` : ""}{property.location.city}, {property.location.region}</p>
        <div className="card-meta"><span>{property.bedrooms} {t("bedrooms").toLowerCase()}</span><span>{property.kind === "apartment" ? t("apartment") : t(property.kind)}</span></div>
        <StatusMessage message={error} error />
      </div>
    </article>
  );
}

function AuthPage() {
  const { t, setProfile, setLanguage } = useApp();
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      if (register) {
        await api("/auth/register/", { method: "POST", body: JSON.stringify(values) });
      }
      const session = await api<{ access: string; refresh: string }>("/auth/token/", {
        method: "POST",
        body: JSON.stringify({ username: values.username, password: values.password }),
      });
      saveSession(session);
      const profile = await apiClient.profile();
      setProfile(profile);
      setLanguage(profile.preferred_language);
      navigate("/dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("requestFailed"));
    } finally {
      setBusy(false);
    }
  };

  return <section className="auth-layout"><div className="auth-aside"><span className="brand-mark">E</span><h1>{t("searchTitle")}</h1><p>{t("searchSubtitle")}</p></div>
    <form className="form-card auth-card" onSubmit={(event) => void submit(event)}>
      <span className="eyebrow">{t("brand")}</span><h2>{register ? t("createAccount") : t("signIn")}</h2>
      {register && <><label>{t("email")}<input name="email" type="email" required autoComplete="email" /></label><div className="form-row"><label>{t("firstName")}<input name="first_name" autoComplete="given-name" /></label><label>{t("lastName")}<input name="last_name" autoComplete="family-name" /></label></div><label>{t("phone")}<input name="phone_number" autoComplete="tel" /></label><label>{t("role")}<select name="role"><option value="renter">{t("renter")}</option><option value="buyer">{t("buyer")}</option><option value="owner">{t("owner")}</option><option value="agent">{t("agent")}</option></select></label></>}
      <label>{t("username")}<input name="username" required autoComplete="username" /></label>
      <label>{t("password")}<input name="password" type="password" required minLength={register ? 10 : 1} autoComplete={register ? "new-password" : "current-password"} /></label>
      <StatusMessage message={error} error />
      <button className="button button-accent full-width" type="submit" disabled={busy}>{busy ? t("loading") : register ? t("createAccount") : t("signIn")}</button>
      <p className="form-switch">{register ? t("haveAccount") : t("needAccount")} <button type="button" className="text-button" onClick={() => setRegister(!register)}>{register ? t("signIn") : t("register")}</button></p>
    </form>
  </section>;
}

function PropertyPage() {
  const { id = "" } = useParams();
  const { t, profile } = useApp();
  const [property, setProperty] = useState<Property | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setBusy(true);
    void apiClient.property(id).then(setProperty).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t("requestFailed"))).finally(() => setBusy(false));
  }, [id, t]);

  const requestViewing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile) { setError(t("signInToContinue")); return; }
    const data = new FormData(event.currentTarget);
    try {
      await api("/viewings/", { method: "POST", body: JSON.stringify({ property: Number(id), requested_at: new Date(String(data.get("requested_at"))).toISOString(), message: data.get("message") }) });
      setMessage(t("viewingSent"));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };

  const report = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile) { setError(t("signInToContinue")); return; }
    const data = new FormData(event.currentTarget);
    try {
      await api("/reports/", { method: "POST", body: JSON.stringify({ property: Number(id), reason: data.get("reason"), details: data.get("details") }) });
      setMessage(t("reportSent"));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };

  if (busy) return <p className="muted">{t("loading")}</p>;
  if (!property) return <div className="content-section"><StatusMessage message={error || t("error")} error /><Link to="/">{t("backToSearch")}</Link></div>;
  const position = property.latitude && property.longitude ? [Number(property.latitude), Number(property.longitude)] as [number, number] : null;
  return <section className="content-section detail-page">
    <Link className="back-link" to="/">← {t("backToSearch")}</Link>
    <div className="detail-gallery">{property.images.length ? property.images.map((image) => <img src={image.image} alt={image.alt_text || property.title} key={image.id} />) : <div className="photo-placeholder detail-placeholder">⌂<span>{t("noImage")}</span></div>}</div>
    <div className="detail-columns"><div className="detail-main">
      <div className="detail-heading"><div><span className="eyebrow">{t(property.kind)} · {t(property.listing_type)}</span><h1>{property.title}</h1><p className="location-line">{property.location.neighborhood ? `${property.location.neighborhood}, ` : ""}{property.location.city}, {property.location.region}</p></div><div className="price detail-price">{Number(property.price_etb).toLocaleString()} <small>ETB {property.listing_type === "rent" ? t("perMonth") : ""}</small></div></div>
      <h2>{t("details")}</h2><p className="description">{property.description}</p>
      <div className="detail-facts"><span>{property.bedrooms} {t("bedrooms").toLowerCase()}</span><span>{property.bathrooms} {t("bathrooms").toLowerCase()}</span>{property.area_sqm && <span>{property.area_sqm} m²</span>}</div>
      <h2>{t("map")}</h2>{position ? <MapContainer center={position} zoom={15} scrollWheelZoom={false} className="map"><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><Marker position={position} /></MapContainer> : <p className="muted">{property.location.city}, {property.location.region} — <a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer">{t("openMap")}</a></p>}
      {property.address && <p>{t("address")}: {property.address}</p>}
    </div><aside className="detail-sidebar"><div className="form-card">
      <h2>{t("requestViewing")}</h2><p>{property.owner_name} {property.owner_verified && <span className="verified-pill">✓ {t("verified")}</span>}</p>
      <form onSubmit={(event) => void requestViewing(event)}><label>{t("viewingDate")}<input name="requested_at" type="datetime-local" required min={new Date().toISOString().slice(0, 16)} /></label><label>{t("details")}<textarea name="message" rows={3} /></label><button className="button button-accent full-width">{t("sendRequest")}</button></form>
    </div>    <div className="form-card"><h2>{t("report")}</h2><form onSubmit={(event) => void report(event)}><label>{t("reportReason")}<select name="reason"><option value="misleading">{t("misleading")}</option><option value="fraud">{t("fraud")}</option><option value="duplicate">{t("duplicate")}</option><option value="other">{t("other")}</option></select></label><label>{t("reportDetails")}<textarea name="details" required minLength={8} maxLength={3000} rows={3} /></label><button className="button button-outline full-width">{t("submitReport")}</button></form></div>
      <StatusMessage message={message} /><StatusMessage message={error} error />
    </aside></div>
  </section>;
}

function DashboardPage() {
  const { profile, t } = useApp();
  const [properties, setProperties] = useState<Property[]>([]);
  const [viewings, setViewings] = useState<Array<{ id: number; property: number; requested_at: string; status: string }>>([]);
  const [error, setError] = useState("");
  useRequireUser();

  useEffect(() => {
    if (!profile) return;
    Promise.all([apiClient.properties("?mine=true"), list("/viewings/")])
      .then(([own, visits]) => { setProperties(own); setViewings(visits as typeof viewings); })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t("requestFailed")));
  }, [profile, t]);

  if (!profile) return <div className="content-section"><p>{t("signInRequired")}</p><Link to="/auth">{t("signIn")}</Link></div>;
  const updateViewing = async (id: number, status: string) => {
    try {
      await api(`/viewings/${id}/`, { method: "PATCH", body: JSON.stringify({ status }) });
      setViewings((items) => items.map((item) => item.id === id ? { ...item, status } : item));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };
  const canModerate = profile.role === "moderator" || profile.role === "admin";
  const canList = ["owner", "agent", "admin"].includes(profile.role);
  return <section className="content-section dashboard">
    <div className="dashboard-heading"><div><span className="eyebrow">{t("dashboard")}</span><h1>{profile.first_name || profile.username}</h1><p>{t("dashboardIntro")}</p></div>{canList && <Link className="button button-accent" to="/new-listing">＋ {t("addHome")}</Link>}</div>
    <StatusMessage message={error} error />
    <div className="dashboard-stats"><div><strong>{properties.length}</strong><span>{t("myListings")}</span></div><div><strong>{viewings.length}</strong><span>{t("viewingRequests")}</span></div><div><strong>{profile.is_owner_verified ? "✓" : "—"}</strong><span>{t("verified")}</span></div></div>
    {canModerate && <Link className="button button-outline" to="/moderation">{t("moderator")}</Link>}
    {profile.role === "owner" && <OwnerVerificationPanel />}
    <div className="section-heading"><h2>{t("myListings")}</h2>{canList && <Link to="/new-listing">{t("addHome")} →</Link>}</div>
    {properties.length ? <div className="listing-list">{properties.map((property) => <div className="listing-row" key={property.id}><Link to={`/properties/${property.id}`}><strong>{property.title}</strong><span>{property.location.city}</span></Link><span className={`status status-${property.status}`}>{t(property.status)}</span><span>{Number(property.price_etb).toLocaleString()} ETB</span>{canList && <Link className="text-button" to={`/new-listing?edit=${property.id}`}>{t("editListing")}</Link>}</div>)}</div> : <p className="muted">{t("noHomes")}</p>}
    <div className="section-heading"><h2>{t("viewingRequests")}</h2></div>
    {viewings.map((visit) => <div className="listing-row" key={visit.id}><Link to={`/properties/${visit.property}`}>{t("propertyNumber")} #{visit.property}</Link><span>{new Date(visit.requested_at).toLocaleString()}</span><span>{t(visit.status as MessageKey)}</span>{visit.status === "requested" && <><button className="text-button" onClick={() => void updateViewing(visit.id, "confirmed")}>{t("approve")}</button><button className="text-button" onClick={() => void updateViewing(visit.id, "declined")}>{t("reject")}</button></>}</div>)}
  </section>;
}

function ListingForm() {
  const { profile, t } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("edit");
  const [existing, setExisting] = useState<Property | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useRequireUser();

  useEffect(() => {
    if (!editId) return;
    void apiClient.property(editId).then(setExisting).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t("requestFailed")));
  }, [editId, t]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const region = String(data.get("region")).trim();
      const city = String(data.get("city")).trim();
      if (!region || !city) throw new Error(t("cityRegionRequired"));
      const existingLocations = await apiClient.locations();
      const match = existingLocations.find((location) => location.city.toLowerCase() === city.toLowerCase() && location.region.toLowerCase() === region.toLowerCase() && location.neighborhood.toLowerCase() === String(data.get("neighborhood")).toLowerCase());
      const locationId = match ? match.id : (await api<{ id: number }>("/locations/", { method: "POST", body: JSON.stringify({ region, city, neighborhood: data.get("neighborhood") }) })).id;
      const property = await api<Property>(editId ? `/properties/${editId}/` : "/properties/", { method: editId ? "PATCH" : "POST", body: JSON.stringify({
        title: data.get("title"), description: data.get("description"), kind: data.get("kind"),
        listing_type: data.get("listing_type"), price_etb: data.get("price_etb"),
        bedrooms: data.get("bedrooms"), bathrooms: data.get("bathrooms"), area_sqm: data.get("area_sqm") || null,
        address: data.get("address"), latitude: data.get("latitude") || null, longitude: data.get("longitude") || null,
        location_id: locationId,
      }) });
      const photos = data.getAll("images").filter((file): file is File => file instanceof File && file.size > 0);
      for (const image of photos) {
        const upload = new FormData(); upload.append("image", image);
        await api(`/properties/${property.id}/images/`, { method: "POST", body: upload });
      }
      setMessage(t(editId ? "listingUpdated" : "listingCreated"));
      window.setTimeout(() => navigate("/dashboard"), 800);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("requestFailed"));
    }
  };

  if (!profile) return <div className="content-section"><p>{t("signInRequired")}</p><Link to="/auth">{t("signIn")}</Link></div>;
  if (editId && !existing && !error) return <section className="content-section narrow-content"><p>{t("loading")}</p></section>;
  return <section className="content-section narrow-content"><Link className="back-link" to="/dashboard">← {t("dashboard")}</Link><span className="eyebrow">{t("dashboard")}</span><h1>{t(editId ? "editListing" : "addHome")}</h1>
    <form key={existing ? existing.id : "new"} className="form-card listing-form" onSubmit={(event) => void submit(event)}>
      <h2>{t("propertyDetails")}</h2>
      <label>{t("title")}<input name="title" required maxLength={180} defaultValue={existing?.title || ""} /></label>
      <label>{t("description")}<textarea name="description" rows={5} required minLength={20} defaultValue={existing?.description || ""} /></label>
      <div className="form-row"><label>{t("propertyType")}<select name="kind" required defaultValue={existing?.kind || "house"}><option value="house">{t("house")}</option><option value="apartment">{t("apartment")}</option><option value="villa">{t("villa")}</option><option value="commercial">{t("commercial")}</option><option value="land">{t("land")}</option></select></label><label>{t("listingType")}<select name="listing_type" defaultValue={existing?.listing_type || "rent"}><option value="rent">{t("rent")}</option><option value="sale">{t("sale")}</option></select></label></div>
      <div className="form-row"><label>{t("price")}<input name="price_etb" type="number" min="0" step="0.01" required defaultValue={existing?.price_etb || ""} /></label><label>{t("bedrooms")}<input name="bedrooms" type="number" min="0" defaultValue={existing?.bedrooms || 0} /></label><label>{t("bathrooms")}<input name="bathrooms" type="number" min="0" defaultValue={existing?.bathrooms || 0} /></label></div>
      <label>{t("area")}<input name="area_sqm" type="number" min="0" step="0.01" defaultValue={existing?.area_sqm || ""} /></label>
      <h2>{t("city")} / {t("region")}</h2>
      <div className="form-row"><label>{t("region")}<input name="region" required defaultValue={existing?.location.region || ""} /></label><label>{t("city")}<input name="city" required defaultValue={existing?.location.city || ""} /></label></div>
      <label>{t("neighborhood")}<input name="neighborhood" defaultValue={existing?.location.neighborhood || ""} /></label><label>{t("address")}<input name="address" defaultValue={existing?.address || ""} /></label>
      <div className="form-row"><label>{t("latitude")}<input name="latitude" type="number" min="-90" max="90" step="any" defaultValue={existing?.latitude || ""} /></label><label>{t("longitude")}<input name="longitude" type="number" min="-180" max="180" step="any" defaultValue={existing?.longitude || ""} /></label></div>
      <label>{t("uploadPhotos")}<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple /></label>
      <StatusMessage message={message} /><StatusMessage message={error} error />
      <button className="button button-accent" type="submit">{t(editId ? "saveChanges" : "createListing")}</button>
    </form>
  </section>;
}

function FavoritesPage() {
  const { t, profile } = useApp();
  const [properties, setProperties] = useState<Property[]>([]);
  const [error, setError] = useState("");
  useRequireUser();
  useEffect(() => {
    if (!profile) return;
    void list<{ id: number; property: number }>("/favorites/")
      .then((favorites) => Promise.all(favorites.map((favorite) => apiClient.property(String(favorite.property)))))
      .then(setProperties)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t("requestFailed")));
  }, [profile, t]);
  return <section className="content-section"><span className="eyebrow">{t("dashboard")}</span><h1>{t("favorites")}</h1><StatusMessage message={error} error />{properties.length ? <div className="property-grid">{properties.map((property) => <PropertyCard key={property.id} property={{ ...property, is_favorite: true }} onUpdate={(updated) => setProperties((items) => updated.is_favorite ? items : items.filter((item) => item.id !== updated.id))} />)}</div> : <div className="empty-state"><span>♡</span><p>{t("noFavorites")}</p><Link to="/">{t("backToSearch")}</Link></div>}</section>;
}

function NotificationsPage() {
  const { t, profile } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [error, setError] = useState("");
  useRequireUser();
  useEffect(() => {
    if (!profile) return;
    void apiClient.notifications().then(setItems).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t("requestFailed")));
  }, [profile, t]);
  const markRead = async (item: NotificationItem) => {
    try {
      await api(`/notifications/${item.id}/`, { method: "PATCH", body: JSON.stringify({ is_read: true }) });
      setItems((notifications) => notifications.map((notification) => notification.id === item.id ? { ...notification, is_read: true } : notification));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };
  return <section className="content-section narrow-content"><span className="eyebrow">{t("dashboard")}</span><h1>{t("notifications")}</h1><StatusMessage message={error} error />{items.map((item) => <article className={`notification ${item.is_read ? "read" : ""}`} key={item.id}><div><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString()}</small></div>{!item.is_read && <button className="text-button" onClick={() => void markRead(item)}>{t("markRead")}</button>}</article>)}</section>;
}

function ProfilePage() {
  const { profile, setProfile, t } = useApp();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useRequireUser();
  if (!profile) return <p>{t("signInRequired")}</p>;
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const updated = await api<Profile>("/profile/", { method: "PATCH", body: JSON.stringify(data) });
      setProfile(updated); setMessage(t("profileSaved")); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };
  return <section className="content-section narrow-content"><span className="eyebrow">{t("accountSettings")}</span><h1>{t("profile")}</h1><form className="form-card" onSubmit={(event) => void save(event)}><label>{t("email")}<input value={profile.email} disabled /></label><label>{t("username")}<input value={profile.username} disabled /></label><div className="form-row"><label>{t("firstName")}<input name="first_name" defaultValue={profile.first_name} /></label><label>{t("lastName")}<input name="last_name" defaultValue={profile.last_name} /></label></div><label>{t("phone")}<input name="phone_number" defaultValue={profile.phone_number} /></label><label>{t("language")}<select name="preferred_language" defaultValue={profile.preferred_language}><option value="en">{t("english")}</option><option value="am">{t("amharic")}</option></select></label><StatusMessage message={message} /><StatusMessage message={error} error /><button className="button button-accent">{t("saveChanges")}</button></form></section>;
}

function SettingsPage() {
  const { t, language, setLanguage } = useApp();
  return <section className="content-section narrow-content"><span className="eyebrow">{t("accountSettings")}</span><h1>{t("settings")}</h1><div className="form-card"><label>{t("language")}<select value={language} onChange={(event) => setLanguage(event.target.value as Language)}><option value="en">{t("english")}</option><option value="am">{t("amharic")}</option></select></label></div></section>;
}

function StaticPage({ page }: { page: "help" | "privacy" | "terms" }) {
  const { t } = useApp();
  const heading: Record<typeof page, MessageKey> = { help: "help", privacy: "privacy", terms: "terms" };
  const body: Record<typeof page, MessageKey> = { help: "helpIntro", privacy: "privacyText", terms: "termsText" };
  return <section className="content-section narrow-content"><span className="eyebrow">{t("brand")}</span><h1>{t(heading[page])}</h1><div className="form-card"><p>{t(body[page])}</p>{page === "help" && <Link to="/">{t("backToSearch")}</Link>}</div></section>;
}

function ModerationPage() {
  const { profile, t } = useApp();
  const [items, setItems] = useState<Property[]>([]);
  const [verifications, setVerifications] = useState<Array<{ id: number; username: string; status: string }>>([]);
  const [error, setError] = useState("");
  useRequireUser();
  useEffect(() => {
    if (!profile || !["moderator", "admin"].includes(profile.role)) return;
    void Promise.all([
      apiClient.properties("?status=pending"),
      list<{ id: number; username: string; status: string }>("/verifications/"),
    ]).then(([properties, requests]) => {
      setItems(properties);
      setVerifications(requests.filter((request) => request.status === "pending"));
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t("requestFailed")));
  }, [profile, t]);
  const moderate = async (property: Property, action: "approve" | "reject") => {
    try {
      await api(`/properties/${property.id}/moderate/`, { method: "POST", body: JSON.stringify({ action }) });
      setItems((current) => current.filter((item) => item.id !== property.id));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };
  const reviewVerification = async (id: number, decision: "approved" | "rejected") => {
    try {
      await api(`/verifications/${id}/review/`, { method: "POST", body: JSON.stringify({ status: decision }) });
      setVerifications((requests) => requests.filter((request) => request.id !== id));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };
  if (!profile || !["moderator", "admin"].includes(profile.role)) return <section className="content-section"><h1>{t("moderator")}</h1><StatusMessage message={t("signInRequired")} error /></section>;
  return <section className="content-section"><span className="eyebrow">{t("dashboard")}</span><h1>{t("moderator")}</h1><StatusMessage message={error} error />
    <h2>{t("availableHomes")}</h2>{items.map((property) => <article className="listing-row" key={property.id}><Link to={`/properties/${property.id}`}>{property.title}</Link><span>{property.location.city}</span><button className="button button-accent" onClick={() => void moderate(property, "approve")}>{t("approve")}</button><button className="button button-outline" onClick={() => void moderate(property, "reject")}>{t("reject")}</button></article>)}
    <h2>{t("verificationReview")}</h2>{verifications.map((request) => <article className="listing-row" key={request.id}><strong>{request.username}</strong><button className="text-button" onClick={() => void download(`/verifications/${request.id}/document/`, `verification-${request.id}`)}>{t("uploadDocument")}</button><button className="button button-accent" onClick={() => void reviewVerification(request.id, "approved")}>{t("approveVerification")}</button><button className="button button-outline" onClick={() => void reviewVerification(request.id, "rejected")}>{t("rejectVerification")}</button></article>)}
    {!verifications.length && <p className="muted">{t("noVerification")}</p>}
  </section>;
}

function OwnerVerificationPanel() {
  const { t } = useApp();
  const [requests, setRequests] = useState<Array<{ id: number; status: string }>>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void list<{ id: number; status: string }>("/verifications/")
      .then(setRequests)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t("requestFailed")));
  }, [t]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("document");
    if (!(file instanceof File) || !file.size) { setError(t("required")); return; }
    const payload = new FormData();
    payload.append("document", file);
    try {
      await api("/verifications/", { method: "POST", body: payload });
      setRequests(await list<{ id: number; status: string }>("/verifications/"));
      setMessage(t("verificationSubmitted"));
      setError("");
      form.reset();
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("requestFailed")); }
  };
  return <div className="form-card verification-panel"><h2>{t("verification")}</h2>
    {requests.map((request) => <p key={request.id}>{request.status === "pending" ? t("verificationPending") : t(request.status as MessageKey)}</p>)}
    {!requests.some((request) => request.status === "pending") && <form onSubmit={(event) => void submit(event)}><label>{t("uploadDocument")}<input name="document" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required /></label><button className="button button-outline" type="submit">{t("verification")}</button></form>}
    <StatusMessage message={message} /><StatusMessage message={error} error />
  </div>;
}

export default App;

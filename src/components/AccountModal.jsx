import React from 'react';
import {
  X,
  User,
  LogIn,
  UserPlus,
  LogOut,
  Trash2,
  ShieldCheck,
  MapPin,
  Phone,
  AlertCircle,
  CheckCircle2,
  ShoppingBag,
} from 'lucide-react';
import {
  DALOA_NEIGHBORHOODS,
  isValidIvorianPhone,
  formatPhoneDisplay,
} from '../../shared/catalog.js';
import { apiFetch } from '../lib/api.js';
import PasswordInput from './PasswordInput.jsx';

// Périmètre commercial actuel de Pèrokadô : la commune de rattachement reste
// Daloa ; les quartiers proposés sont ceux réellement desservis (cœur de ville
// + périphérie), repris de la même liste que le calcul des frais de livraison.
const CITY = 'Daloa';

const NEIGHBORHOOD_GROUPS = [
  {
    zoneId: 'daloa-commune',
    label: 'Daloa Commune (cœur de ville)',
    items: DALOA_NEIGHBORHOODS.filter((n) => n.zoneId === 'daloa-commune'),
  },
  {
    zoneId: 'daloa-peripherie',
    label: 'Daloa Périphérie (villages desservis)',
    items: DALOA_NEIGHBORHOODS.filter((n) => n.zoneId === 'daloa-peripherie'),
  },
];

const inputClass =
  'w-full px-3 py-2 rounded border border-[#888C8C] text-sm focus:outline-none focus:ring-2 focus:ring-[#1F7055]';
const labelClass = 'block text-xs font-bold text-[#0F1111] mb-1';

/**
 * Compte client FACULTATIF : inscription et connexion par téléphone ivoirien +
 * mot de passe, consultation/suppression du compte. La commande sans compte
 * reste toujours disponible (voir CartDrawer) — ce module ne remplace jamais le
 * parcours panier/commande invité.
 */
export function AccountModal({ open, onClose, customer, onAuthChange, whatsappNumber }) {
  const [mode, setMode] = React.useState('login'); // 'login' | 'register'
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [success, setSuccess] = React.useState('');

  // Connexion
  const [loginPhone, setLoginPhone] = React.useState('');
  const [loginPassword, setLoginPassword] = React.useState('');

  // Inscription
  const [lastName, setLastName] = React.useState('');
  const [firstName, setFirstName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [neighborhood, setNeighborhood] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [passwordConfirm, setPasswordConfirm] = React.useState('');

  // Suppression de compte
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState('');
  const [deleteConfirmation, setDeleteConfirmation] = React.useState('');

  React.useEffect(() => {
    if (!open) return;
    setError('');
    setSuccess('');
    setBusy(false);
    setDeleteOpen(false);
    setDeletePassword('');
    setDeleteConfirmation('');
    setMode(customer ? 'account' : 'login');
  }, [open, customer]);

  if (!open) return null;

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    if (!isValidIvorianPhone(loginPhone)) {
      setError('Mobile ivoirien requis : 10 chiffres, préfixe 01, 05 ou 07.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { phone: loginPhone, password: loginPassword },
      });
      onAuthChange?.(res.customer);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Connexion impossible. Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    if (!isValidIvorianPhone(phone)) {
      setError('Mobile ivoirien requis : 10 chiffres, préfixe 01, 05 ou 07.');
      return;
    }
    if (password !== passwordConfirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: {
          lastName: lastName.trim(),
          firstName: firstName.trim(),
          phone: phone.trim(),
          city: CITY,
          neighborhood,
          password,
          passwordConfirm,
        },
      });
      onAuthChange?.(res.customer);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Inscription impossible. Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setError('');
    setBusy(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', body: {} });
      onAuthChange?.(null);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Déconnexion impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = customer?.hasPassword
        ? { password: deletePassword }
        : { confirmation: deleteConfirmation.trim() };
      await apiFetch('/api/customer/account', { method: 'DELETE', body });
      onAuthChange?.(null);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Suppression impossible. Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 bg-black/65 overflow-y-auto overscroll-contain"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Mon compte Pèrôkadô"
    >
      {/* items-start sur mobile : un panier plus haut que l'écran défile depuis
          le haut, sans jamais rogner le haut du formulaire (piège classique du
          centrage vertical + overflow). Le panier reste centré dès sm. */}
      <div
        className="relative bg-white rounded-lg w-full max-w-md sm:my-auto overflow-hidden shadow-2xl border border-[#E6DFD2]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#41463A] text-white">
          <span className="text-sm font-bold flex items-center gap-2">
            <User className="w-4 h-4 text-[#C6743B]" />
            Mon compte Pèrôkadô
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-full hover:bg-[#59614C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Un seul contexte de défilement (celui du fond) : pas de double
            scrollbar imbriquée, le formulaire complet est atteignable sur
            tous les écrans, du petit téléphone au grand écran. */}
        <div className="p-4 sm:p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-[#FCF4F4] border border-[#CC0C39] text-xs text-[#CC0C39]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">{error}</span>
            </div>
          )}
          {success && (
            <div className="flex items-start gap-2 p-3 rounded-md bg-[#F2FBF2] border border-[#B7E4B7] text-xs text-[#007600]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* COMPTE CONNECTÉ */}
          {/* ---------------------------------------------------------------- */}
          {customer ? (
            <div className="space-y-4">
              <div className="rounded-md border border-[#E6DFD2] bg-[#F8F5EE] p-4 space-y-2 text-sm">
                <p className="font-bold text-[#0F1111]">
                  {[customer.firstName, customer.lastName].filter(Boolean).join(' ') ||
                    customer.name}
                </p>
                <p className="text-xs text-[#565959] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {customer.phone ? formatPhoneDisplay(customer.phone) : '—'}
                </p>
                <p className="text-xs text-[#565959] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {customer.city || CITY}
                  {customer.neighborhood ? ` — ${customer.neighborhood}` : ''}
                </p>
                <p className="text-[11px] text-[#565959] flex items-center gap-1.5 pt-1 border-t border-[#E6DFD2]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1F7055]" />
                  Vos commandes sont automatiquement liées à ce compte.
                </p>
              </div>

              <div className="rounded-md border border-[#E6DFD2] p-3.5 text-[11px] text-[#565959] space-y-1.5">
                <p>
                  <strong className="text-[#0F1111]">Compte facultatif :</strong> vous pouvez
                  toujours commander sans compte depuis le panier.
                </p>
                <a
                  href="/legal/confidentialite.html"
                  className="text-[#1F7055] font-semibold underline"
                >
                  Données de mon compte et politique de confidentialité
                </a>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={busy}
                className="w-full py-2.5 rounded-full bg-white hover:bg-[#F8F5EE] border border-[#E6DFD2] text-[#0F1111] text-sm font-bold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Se déconnecter
              </button>

              {!deleteOpen ? (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="w-full py-2 rounded-full bg-white hover:bg-[#FCF4F4] border border-[#E6DFD2] text-[#CC0C39] text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Supprimer mon compte
                </button>
              ) : (
                <form
                  onSubmit={handleDeleteAccount}
                  className="rounded-md border border-[#CC0C39] bg-[#FCF4F4] p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-bold text-[#CC0C39]">
                    Suppression définitive du compte
                  </p>
                  <p className="text-[11px] text-[#565959]">
                    Votre profil sera supprimé. Les commandes déjà passées sont conservées pour
                    le suivi et le service après-vente.
                  </p>
                  {customer.hasPassword ? (
                    <div>
                      <label className={labelClass} htmlFor="pkd-delete-password">
                        Votre mot de passe *
                      </label>
                      <PasswordInput
                        id="pkd-delete-password"
                        
                        required
                        autoComplete="current-password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  ) : (
                    <div>
                      <label className={labelClass} htmlFor="pkd-delete-confirm">
                        Tapez <strong>SUPPRIMER</strong> pour confirmer *
                      </label>
                      <input
                        id="pkd-delete-confirm"
                        type="text"
                        required
                        value={deleteConfirmation}
                        onChange={(e) => setDeleteConfirmation(e.target.value)}
                        placeholder="SUPPRIMER"
                        className={inputClass}
                      />
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDeleteOpen(false)}
                      className="flex-1 py-2 rounded-full bg-white border border-[#E6DFD2] text-xs font-semibold cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 py-2 rounded-full bg-[#CC0C39] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {busy ? 'Suppression…' : 'Confirmer'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <>
              {/* ONGLETS Connexion / Inscription */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`py-2 rounded-full text-xs font-bold border cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    mode === 'login'
                      ? 'bg-[#41463A] text-white border-[#41463A]'
                      : 'bg-white text-[#0F1111] border-[#E6DFD2]'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Se connecter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`py-2 rounded-full text-xs font-bold border cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    mode === 'register'
                      ? 'bg-[#41463A] text-white border-[#41463A]'
                      : 'bg-white text-[#0F1111] border-[#E6DFD2]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Créer un compte
                </button>
              </div>

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-3">
                  <div>
                    <label className={labelClass} htmlFor="pkd-login-phone">
                      Numéro de téléphone ivoirien *
                    </label>
                    <input
                      id="pkd-login-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      autoComplete="tel-national"
                      maxLength={20}
                      value={loginPhone}
                      onChange={(e) => setLoginPhone(e.target.value)}
                      placeholder="07 00 00 00 00"
                      className={inputClass}
                    />
                    {loginPhone.length > 0 && !isValidIvorianPhone(loginPhone) && (
                      <p className="text-[11px] text-red-700 mt-1">
                        Mobile ivoirien requis : 10 chiffres, préfixe 01, 05 ou 07.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="pkd-login-password">
                      Mot de passe *
                    </label>
                    <PasswordInput
                      id="pkd-login-password"
                      
                      required
                      autoComplete="current-password"
                      maxLength={128}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] text-[#0F1111] text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'Connexion…' : 'Se connecter'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3">
                  {/* Identité : une colonne sur petit écran, deux dès sm */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass} htmlFor="pkd-reg-lastname">
                        Nom *
                      </label>
                      <input
                        id="pkd-reg-lastname"
                        type="text"
                        required
                        minLength={2}
                        maxLength={60}
                        autoComplete="family-name"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Konan"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="pkd-reg-firstname">
                        Prénom *
                      </label>
                      <input
                        id="pkd-reg-firstname"
                        type="text"
                        required
                        minLength={2}
                        maxLength={60}
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Awa"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass} htmlFor="pkd-reg-phone">
                      Numéro de téléphone ivoirien *
                    </label>
                    <input
                      id="pkd-reg-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      autoComplete="tel-national"
                      maxLength={20}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="07 00 00 00 00"
                      className={inputClass}
                    />
                    {phone.length > 0 && !isValidIvorianPhone(phone) && (
                      <p className="text-[11px] text-red-700 mt-1">
                        Mobile ivoirien requis : 10 chiffres, préfixe 01, 05 ou 07.
                      </p>
                    )}
                  </div>

                  {/* Ville et quartier */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass} htmlFor="pkd-reg-city">
                        Ville / commune *
                      </label>
                      <select id="pkd-reg-city" value={CITY} disabled className={inputClass}>
                        <option value="Daloa">Daloa</option>
                      </select>
                      <p className="text-[10px] text-[#565959] mt-1">
                        Notre périmètre actuel : Daloa et sa périphérie.
                      </p>
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="pkd-reg-neighborhood">
                        Quartier *
                      </label>
                      <select
                        id="pkd-reg-neighborhood"
                        required
                        value={neighborhood}
                        onChange={(e) => setNeighborhood(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Choisir…</option>
                        {NEIGHBORHOOD_GROUPS.map((group) => (
                          <optgroup key={group.zoneId} label={group.label}>
                            {group.items.map((n) => (
                              <option key={n.name} value={n.name}>
                                {n.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Mots de passe */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass} htmlFor="pkd-reg-password">
                        Mot de passe *
                      </label>
                      <PasswordInput
                        id="pkd-reg-password"
                        
                        required
                        autoComplete="new-password"
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="10 caractères minimum"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="pkd-reg-password-confirm">
                        Confirmation *
                      </label>
                      <PasswordInput
                        id="pkd-reg-password-confirm"
                        
                        required
                        autoComplete="new-password"
                        maxLength={128}
                        value={passwordConfirm}
                        onChange={(e) => setPasswordConfirm(e.target.value)}
                        placeholder="Retapez le mot de passe"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-[#565959]">
                    Compte facultatif : la commande sans compte reste disponible au panier. Vos
                    données servent uniquement à pré-remplir et suivre vos commandes —{' '}
                    <a href="/legal/confidentialite.html" className="text-[#1F7055] underline font-semibold">
                      politique de confidentialité
                    </a>
                    .
                  </p>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] text-[#0F1111] text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'Création…' : 'Créer mon compte'}
                  </button>
                </form>
              )}

              <p className="text-[11px] text-[#565959] text-center pt-1 border-t border-[#F6F3EC]">
                <ShoppingBag className="w-3 h-3 inline mr-1" />
                Besoin d’aide ?{' '}
                <a
                  href={`https://wa.me/${String(whatsappNumber || '2250501303343').replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1F7055] font-semibold underline"
                >
                  Service client WhatsApp
                </a>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * Champ de mot de passe avec bouton « œil » pour afficher / masquer ce qui
 * est tapé au clavier. À utiliser PARTOUT où un mot de passe est saisi
 * (connexion admin ou agent, compte client, espace vendeur, changement de
 * mot de passe, confirmation de suppression…) : le bouton est toujours
 * présent et le champ reste masqué par défaut.
 *
 * Toutes les props sont transmises à l'<input> sous-jacent (value,
 * onChange, required, autoComplete, placeholder, id, maxLength…) ; le
 * padding droit est réservé pour laisser la place au bouton œil.
 */
const PasswordInput = React.forwardRef(function PasswordInput(
  { className = '', wrapperClassName = '', style, ...rest },
  ref,
) {
  const [visible, setVisible] = React.useState(false);
  const label = visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe';
  return (
    <div className={`relative w-full min-w-0 ${wrapperClassName}`}>
      <input
        ref={ref}
        type={visible ? 'text' : 'password'}
        style={{ ...style, paddingRight: style?.paddingRight ?? '2.75rem' }}
        className={className}
        {...rest}
      />
      <button
        type="button"
        aria-label={label}
        aria-pressed={visible}
        title={label}
        onClick={() => setVisible((v) => !v)}
        onMouseDown={(e) => e.preventDefault()}
        className="absolute right-1 top-1/2 flex h-9 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-[#0F443E] focus:outline-none focus:ring-2 focus:ring-[#0F443E]/40"
      >
        {visible ? <EyeOff className="h-5 w-5 shrink-0" /> : <Eye className="h-5 w-5 shrink-0" />}
      </button>
    </div>
  );
});

export default PasswordInput;

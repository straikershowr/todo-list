import { useId, useRef, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Icon } from '../../shared/ui/Icon';
import type { CloudUser } from './model/useCloudAuth';

/** Не закрываем локальное приложение экраном входа: облако подключается по желанию пользователя. */
export function CloudAccount({ client, user }: { client: SupabaseClient | null; user: CloudUser | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!client || busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const credentials = { email: email.trim(), password };
      const result = signup
        ? await client.auth.signUp({ ...credentials, options: { emailRedirectTo: new URL('./', location.href).href } })
        : await client.auth.signInWithPassword(credentials);
      if (result.error) {
        setError(result.error.code === 'invalid_credentials' ? 'Проверьте email и пароль.' :
          result.error.code === 'email_not_confirmed' ? 'Подтвердите email по ссылке из письма.' :
          'Не удалось войти. Проверьте подключение и повторите попытку.');
      } else if (result.data.session) dialog.current?.close();
      else { setPassword(''); setMessage('Подтвердите email по ссылке из письма, затем войдите в аккаунт.'); }
    } catch { setError('Не удалось связаться с сервисом. Попробуйте ещё раз.'); }
    finally { setBusy(false); }
  }

  async function signOut() {
    if (!client || busy) return;
    setBusy(true); setError('');
    try {
      const { error: signOutError } = await client.auth.signOut({ scope: 'local' });
      if (signOutError) setError('Не удалось выйти. Попробуйте ещё раз.');
      else dialog.current?.close();
    } catch { setError('Не удалось выйти. Попробуйте ещё раз.'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <button className={`cloud-account${user ? ' is-connected' : ''}`} type="button" aria-label={user ? 'Мой аккаунт синхронизации' : 'Синхронизация между устройствами'} title={user ? 'Мой аккаунт синхронизации' : 'Синхронизация между устройствами'} onClick={() => dialog.current?.showModal()}><Icon name="cloud" /><span>{user ? 'Аккаунт' : 'Синхронизация'}</span></button>
      <dialog className="account-dialog" ref={dialog} aria-labelledby={titleId} onClose={() => { setPassword(''); setError(''); setMessage(''); }}>
        <div className="account-dialog-heading"><h2 id={titleId}>{user ? 'Ваши задачи с вами' : 'Задачи на всех устройствах'}</h2><button className="button-icon" type="button" aria-label="Закрыть окно синхронизации" onClick={() => dialog.current?.close()}><Icon name="close" /></button></div>
        {!client ? <p>Облачная синхронизация ещё не подключена. Сейчас задачи сохраняются только в этом браузере.</p> : user ? (
          <>
            <p>Вы вошли как <strong>{user.email}</strong>. На другом устройстве откройте этот сайт и войдите в тот же аккаунт.</p>
            <p>Выход вернёт локальные списки этого браузера. Облачные задачи останутся в аккаунте.</p>
            <button className="button-secondary" type="button" disabled={busy} onClick={() => { void signOut(); }}>Выйти на этом устройстве</button>
          </>
        ) : (
          <>
            <p>Войдите в один аккаунт на телефоне и компьютере. При первом входе сохранённые в этом браузере задачи добавятся к вашим облачным спискам.</p>
            <form onSubmit={(event) => { void submit(event); }}>
              <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label>Пароль<input type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              <button className="button-primary" disabled={busy} type="submit">{busy ? 'Подождите…' : signup ? 'Создать аккаунт' : 'Войти'}</button>
              <button className="account-mode" disabled={busy} type="button" onClick={() => { setSignup(!signup); setPassword(''); setMessage(''); setError(''); }}>{signup ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Создать'}</button>
            </form>
          </>
        )}
        {message && <p role="status">{message}</p>}
        {error && <p className="account-error" role="alert">{error}</p>}
      </dialog>
    </>
  );
}

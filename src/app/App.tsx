import { Board } from '../features/board/Board';
import { ThemeToggle } from '../features/theme/ThemeToggle';
import { Icon } from '../shared/ui/Icon';
import { CloudAccount } from '../features/sync/CloudAccount';
import { useCloudAuth } from '../features/sync/model/useCloudAuth';

/** Верхняя панель содержит пояснения, а всё оставшееся пространство занимает полотно. */
export function App() {
  const auth = useCloudAuth();
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Перейти к задачам</a>
      <header className="site-header">
        <a className="brand" href="./" aria-label="Дело — главная"><span className="brand-icon"><Icon name="check" /></span><span>дело<span className="brand-period">.</span></span></a>
        <span className="header-caption">Порядок в делах. Лёгкость в голове.</span>
        <div className="header-actions"><CloudAccount client={auth.client} user={auth.user} /><ThemeToggle /></div>
      </header>
      <main id="main">
        <div className="page-heading">
          <div><h1>Мои задачи<span className="heading-period">.</span></h1><p>Соберите важное в одном месте и двигайтесь в своём темпе.</p></div>
          <details className="board-guide"><summary><Icon name="help" />Как пользоваться</summary>
            <div className="guide-content">
              <strong>Одно дело за другим</strong>
              <p>Создавайте отдельные списки, меняйте их названия прямо в шапке. Перетаскивайте за ручку слева от названия, меняйте размер за правый нижний угол.</p>
              <p>Выберите список в панели, чтобы найти его среди остальных. «Параметры» позволяют точно задать положение и размер. Окна можно перекрывать.</p>
              <p>На телефоне автоматически вписывается последний выбранный список, а при первом открытии — первый. «Вписать» показывает выбранный список целиком; кнопка со значком списка рядом включает обзор всех окон. Размеры списков сохраняются.</p>
              <p>На телефоне дополнительные параметры списков открываются кнопкой настроек рядом с выбором списка.</p>
              <p>Выполненные задачи остаются зачёркнутыми. Удаление задачи или целого списка окончательное. Задачи и расположение автоматически сохраняются в этом браузере.</p>
              <p>Для доступа с телефона и компьютера откройте «Синхронизацию» и войдите в один аккаунт на обоих устройствах. Старые локальные задачи загрузятся при первом входе. Без входа списки доступны только в текущем браузере.</p>
              <p>Каждый шаг считается. Не обязательно успеть всё — начните с одного важного дела.</p>
            </div>
          </details>
        </div>
        {auth.ready ? <Board key={auth.user?.id ?? 'guest'} user={auth.user} /> : <p className="account-loading" role="status">Восстанавливаем вход…</p>}
      </main>
    </div>
  );
}

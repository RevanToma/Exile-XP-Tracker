import { useEffect } from 'react';
import { Overlay } from './components/Overlay';
import { Settings } from './components/Settings';

export function App(): React.JSX.Element {
  const view =
    new URLSearchParams(window.location.search).get('view') === 'settings'
      ? 'settings'
      : 'overlay';

  useEffect(() => {
    document.body.dataset.view = view;
  }, [view]);

  return view === 'settings' ? <Settings /> : <Overlay />;
}

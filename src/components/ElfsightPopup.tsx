import { useEffect } from 'react';

const ELFSIGHT_SCRIPT_ID = 'creatorpilot-elfsight-platform';

export function ElfsightPopup() {
  useEffect(() => {
    if (document.getElementById(ELFSIGHT_SCRIPT_ID)) return;
    const script = document.createElement('script');
    script.id = ELFSIGHT_SCRIPT_ID;
    script.src = 'https://elfsightcdn.com/platform.js';
    script.async = true;
    document.body.appendChild(script);
  }, []);

  return (
    <div
      className="elfsight-app-50d29719-5200-4e0b-97fc-240866609e64"
      data-elfsight-app-lazy
      aria-label="CreatorPilot AI announcements popup"
    />
  );
}

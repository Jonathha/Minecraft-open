import React from 'react';

interface OWMobileLookZoneProps {
  onMobileLook: (dx: number, dy: number) => void;
}

export const OWMobileLookZone: React.FC<OWMobileLookZoneProps> = ({ onMobileLook }) => {
  const touchLookRef = React.useRef<{ x: number; y: number; id: number } | null>(null);

  return (
    <div
      className="fixed inset-0 pointer-events-auto"
      style={{ touchAction: 'none' }}
      onTouchStart={(e) => {
        const t = e.changedTouches[0];
        if (!t) return;
        touchLookRef.current = { x: t.clientX, y: t.clientY, id: t.identifier };
      }}
      onTouchMove={(e) => {
        const ref = touchLookRef.current;
        if (!ref) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === ref.id) {
            onMobileLook((t.clientX - ref.x) * 1.4, (t.clientY - ref.y) * 1.4);
            ref.x = t.clientX;
            ref.y = t.clientY;
            break;
          }
        }
      }}
      onTouchEnd={(e) => {
        const ref = touchLookRef.current;
        if (!ref) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === ref.id) {
            touchLookRef.current = null;
            break;
          }
        }
      }}
    />
  );
};

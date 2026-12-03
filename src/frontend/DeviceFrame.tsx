// DeviceFrame - Device frames para el canvas del plugin frontend

import { ReactNode } from 'react';

interface DeviceFrameProps {
  deviceFrame: 'mobile' | 'tablet' | 'desktop';
  children: ReactNode;
  className?: string;
  showChrome?: boolean;
}

const deviceFrames = {
  mobile: {
    width: 375,
    height: 667,
    borderRadius: '32px',
    borderWidth: '8px',
    borderColor: '#1a1a1a',
    chromeHeight: 0,
  },
  'mobile-landscape': {
    width: 667,
    height: 375,
    borderRadius: '32px',
    borderWidth: '8px',
    borderColor: '#1a1a1a',
    chromeHeight: 0,
  },
  tablet: {
    width: 768,
    height: 1024,
    borderRadius: '20px',
    borderWidth: '6px',
    borderColor: '#1a1a1a',
    chromeHeight: 0,
  },
  'tablet-landscape': {
    width: 1024,
    height: 768,
    borderRadius: '20px',
    borderWidth: '6px',
    borderColor: '#1a1a1a',
    chromeHeight: 0,
  },
  desktop: {
    width: 1440,
    height: 900,
    borderRadius: '12px',
    borderWidth: '1px',
    borderColor: 'rgba(0,0,0,0.1)',
    chromeHeight: 40,
  },
};

export function DeviceFrame({ deviceFrame, children, className = '', showChrome = true }: DeviceFrameProps) {
  const config = deviceFrames[deviceFrame] || deviceFrames.mobile;
  const isDesktop = deviceFrame === 'desktop';

  return (
    <div
      className={`device-frame relative ${className}`}
      style={{
        width: isDesktop ? '100%' : config.width,
        height: isDesktop ? '100%' : config.height,
        maxWidth: isDesktop ? config.width : undefined,
        maxHeight: isDesktop ? config.height : undefined,
        borderRadius: config.borderRadius,
        border: `${config.borderWidth} solid ${config.borderColor}`,
        backgroundColor: '#1a1a1a',
        boxShadow: isDesktop
          ? '0 0 0 1px rgba(0,0,0,0.05), 0 30px 60px rgba(0,0,0,0.15)'
          : '0 0 0 1px rgba(0,0,0,0.1), 0 20px 40px rgba(0,0,0,0.2)',
        overflow: 'hidden',
      }}
    >
      {showChrome && isDesktop && (
        <div
          className="device-chrome"
          style={{
            height: config.chromeHeight,
            background: 'linear-gradient(180deg, #f5f5f5 0%, #e8e8e8 100%)',
            borderBottom: '1px solid rgba(0,0,0,0.1)',
            display: 'flex',
            alignItems: 'center',
            padding: '0 12px',
            position: 'relative',
            zIndex: 10,
          }}
        >
          <div className="traffic-lights" style={{ display: 'flex', gap: '6px' }}>
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#ff5f57' }} />
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#febc2e' }} />
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#28ca42' }} />
          </div>
          <div className="url-bar" style={{
            flex: 1,
            marginLeft: 16,
            padding: '6px 12px',
            background: 'white',
            borderRadius: 100,
            fontSize: 11,
            color: '#999',
            fontFamily: 'system-ui, sans-serif',
            boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.1)',
          }}>
            visual-editor://component-preview
          </div>
        </div>
      )}

      <div
        className="device-screen"
        style={{
          width: '100%',
          height: `calc(100% - ${showChrome && isDesktop ? config.chromeHeight : 0}px)`,
          backgroundColor: 'white',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {children}
      </div>

      {showChrome && !isDesktop && (
        <div
          className="mobile-indicator"
          style={{
            position: 'absolute',
            bottom: 8,
            left: '50%',
            transform: 'translateX(-50%)',
            width: deviceFrame.includes('mobile') ? 134 : 96,
            height: 5,
            borderRadius: '2.5px',
            backgroundColor: 'rgba(255,255,255,0.3)',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}
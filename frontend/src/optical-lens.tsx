import "./optical-lens.css";

const TICKS = Array.from({ length: 72 }, (_, index) => {
  const angle = index * 5 * (Math.PI / 180);
  const major = index % 6 === 0;
  const inner = major ? 207 : 214;
  const outer = 224;
  return {
    x1: 256 + Math.cos(angle) * inner,
    y1: 256 + Math.sin(angle) * inner,
    x2: 256 + Math.cos(angle) * outer,
    y2: 256 + Math.sin(angle) * outer,
    major,
  };
});

const SCREWS = Array.from({ length: 6 }, (_, index) => {
  const angle = (index * 60 + 30) * (Math.PI / 180);
  return {
    x: 256 + Math.cos(angle) * 184,
    y: 256 + Math.sin(angle) * 184,
    angle: index * 60 + 15,
  };
});

const BLADES = Array.from({ length: 8 }, (_, index) => index * 45);

export function OpticalLens() {
  return (
    <div className="optical-scene" aria-hidden="true">
      <div className="optical-orbit optical-orbit-outer" aria-hidden="true" />
      <div className="optical-orbit optical-orbit-inner" aria-hidden="true" />
      <div className="optical-crosshair" aria-hidden="true" />
      <div className="optical-assembly" role="img" aria-label="Dimensional PhishLens optical assembly with eight aperture blades">
        <div className="lens-layer lens-rear" aria-hidden="true">
          <div className="rear-mount">
            <span />
            <span />
            <span />
          </div>
        </div>

        <div className="lens-layer lens-barrel" aria-hidden="true">
          <div className="barrel-rim" />
        </div>

        <div className="lens-layer lens-optic-back" aria-hidden="true">
          <div className="optic-surface optic-surface-back" />
        </div>

        <div className="lens-layer lens-aperture" aria-hidden="true">
          <svg className="aperture-svg" viewBox="0 0 512 512">
            <circle cx="256" cy="256" r="174" className="aperture-seat" />
            <g className="aperture-blades">
              {BLADES.map((rotation) => (
                <path
                  key={rotation}
                  d="M256 88 C330 94 393 143 421 216 L329 250 C307 226 283 213 256 210 Z"
                  transform={`rotate(${rotation} 256 256)`}
                  className="aperture-blade"
                />
              ))}
            </g>
            <circle cx="256" cy="256" r="49" className="aperture-opening" />
            <circle cx="256" cy="256" r="174" className="aperture-edge" />
          </svg>
        </div>

        <div className="lens-layer lens-optic-front" aria-hidden="true">
          <div className="optic-surface optic-surface-front">
            <span className="optic-glint" />
          </div>
        </div>

        <div className="lens-layer lens-front" aria-hidden="true">
          <div className="front-ring">
            <svg className="front-ring-svg" viewBox="0 0 512 512">
              <circle cx="256" cy="256" r="239" className="ring-outer-line" />
              <circle cx="256" cy="256" r="229" className="ring-fine-line" />
              <circle cx="256" cy="256" r="155" className="ring-inner-line" />
              <g className="ring-ticks">
                {TICKS.map((tick, index) => (
                  <line
                    key={index}
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    className={tick.major ? "ring-tick ring-tick-major" : "ring-tick"}
                  />
                ))}
              </g>
              {SCREWS.map((screw) => (
                <g key={screw.angle} transform={`translate(${screw.x} ${screw.y}) rotate(${screw.angle})`}>
                  <circle r="8" className="ring-screw" />
                  <line x1="-4" y1="0" x2="4" y2="0" className="ring-screw-slot" />
                </g>
              ))}
              <text x="256" y="48" textAnchor="middle" className="ring-engraving">PHISHLENS · PL—01</text>
              <text x="256" y="474" textAnchor="middle" className="ring-engraving">STRUCTURAL OPTICS · 78°</text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

import { Icon } from "./Icon";

export function ReportPreview() {
  return <div className="hero-visual">
    <div className="preview-dashboard">
      <div className="preview-heading"><span><Icon name="home" size={16} /> Din områdesrapport</span><span className="pill">FÖRHANDSVISNING</span></div>
      <div className="building-scene" aria-hidden="true">
        <svg viewBox="0 0 560 270" fill="none">
          <circle cx="452" cy="58" r="30" fill="#e5edc9" />
          <path d="M0 216 109 189 220 214 345 186 560 211V270H0Z" fill="#c9d6bf" />
          <path d="M74 103 269 46 455 109 264 167Z" fill="#385449" />
          <path d="M91 107v113l173 48V158Z" fill="#e7e1cc" />
          <path d="M264 158v110l172-52V108Z" fill="#c3cdb7" />
          <path d="m109 113 38 12v32l-38-11Zm58 18 38 12v32l-38-11Zm58 18 24 8v32l-24-8ZM109 164l38 12v32l-38-11Zm58 18 38 12v32l-38-11Zm58 18 24 8v53l-24-8Z" fill="#567267" />
          <path d="m284 163 32-10v29l-32 10Zm50-16 32-10v29l-32 10Zm50-15 32-10v29l-32 10Zm-100 79 32-10v29l-32 10Zm50-16 32-10v29l-32 10Zm50-15 32-10v29l-32 10Z" fill="#4c695e" />
          <path d="M32 230v-74m460 68v-82" stroke="#688465" strokeWidth="6" />
          <ellipse cx="32" cy="160" rx="28" ry="43" fill="#92aa81" /><ellipse cx="493" cy="146" rx="34" ry="51" fill="#829e76" />
          <path d="m0 254 132-25 133 41H0Z" fill="#b5c7aa" />
        </svg>
        <span className="scene-caption"><Icon name="pin" size={13} /> Kunskap om platsen du vill kalla hemma</span>
      </div>
      <div className="preview-summary"><div><span className="eyebrow">ETT BÄTTRE BESLUTSUNDERLAG</span><h3>Hela området.<br />En tydligare bild.</h3></div><span className="preview-seal"><Icon name="shield" size={27} /></span></div>
      <div className="preview-facts">
        <div><Icon name="train" /><span>Vardagen</span><strong>Trafik & service</strong></div>
        <div><Icon name="chart" /><span>Sammanhanget</span><strong>Pris & statistik</strong></div>
        <div><Icon name="shield" /><span>Att undersöka</span><strong>Mark & miljö</strong></div>
      </div>
      <p className="preview-note">Illustration av rapportens innehåll. Dina uppgifter hämtas när du söker.</p>
    </div>
    <div className="floating-note"><span className="floating-check"><Icon name="check" /></span><div><strong>Öppna källor. Tydliga fakta.</strong><small>Mer koll inför nästa bostadsaffär.</small></div></div>
  </div>;
}

export default function SectionIntro({ eyebrow, title, description, action, center = false }) {
  return (
    <div className={`section-intro ${center ? "center" : ""}`}>
      {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
      <div className="section-intro-row">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {action ? <div>{action}</div> : null}
      </div>
    </div>
  );
}

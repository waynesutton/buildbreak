import { SCHEDULE_WEEKS } from "../data/schedule";

export function WeekSchedule() {
  return (
    <section className="schedule-band" aria-label="Five week challenge schedule">
      {SCHEDULE_WEEKS.map((week) => (
        <div key={week.id} className="week-item">
          <span className="week-stars" aria-hidden="true">
            {week.stars}
          </span>
          <span className="week-label">{week.label}</span>
          <span className="week-dates">{week.dates}</span>
          <span className={`week-subtitle ${week.highlight ? "highlight" : ""}`}>
            {week.subtitle}
          </span>
        </div>
      ))}
    </section>
  );
}

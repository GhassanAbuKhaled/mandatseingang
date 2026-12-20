import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AnfrageText } from '../src/components/anfrage-text.tsx';

const text = `Sehr geehrte Damen und Herren,

am 14.12.2026 haben wir per E-Mail die Information erhalten.
Bitte melden Sie sich.

Mit freundlichen Grüßen`;

describe('AnfrageText', () => {
  it('zeigt Zitate der KI als <mark>, den Rest als Text, Absätze als <p>', () => {
    const { container } = render(
      <AnfrageText text={text} zitate={['haben wir per E-Mail die Information erhalten']} />,
    );
    const marks = container.querySelectorAll('mark');
    expect(marks).toHaveLength(1);
    expect(marks[0]).toHaveTextContent('haben wir per E-Mail die Information erhalten');
    expect(container.querySelectorAll('p')).toHaveLength(3);
    expect(screen.getByText(/Mit freundlichen Grüßen/)).toBeInTheDocument();
  });

  it('eine Markierung über einen Absatz hinweg wird je Absatz geteilt', () => {
    const { container } = render(
      <AnfrageText
        text={'Erster Absatz endet hier.\n\nZweiter Absatz beginnt.'}
        zitate={['endet hier. Zweiter Absatz']}
      />,
    );
    const marks = [...container.querySelectorAll('mark')].map((m) => m.textContent);
    expect(marks).toEqual(['endet hier.', 'Zweiter Absatz']);
  });

  it('HTML im Anfragetext bleibt Text (kein Element entsteht)', () => {
    const boese = 'Hallo <img src=x onerror="alert(1)"> und <b>fett</b> – bitte prüfen Sie das.';
    const { container } = render(
      <AnfrageText text={boese} zitate={['<b>fett</b> – bitte prüfen']} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(container).toHaveTextContent('Hallo <img src=x onerror="alert(1)"> und');
    expect(container.querySelector('mark')).toHaveTextContent('<b>fett</b> – bitte prüfen');
  });

  it('ohne Zitate keine Markierung', () => {
    const { container } = render(<AnfrageText text={text} zitate={[]} />);
    expect(container.querySelector('mark')).toBeNull();
  });
});

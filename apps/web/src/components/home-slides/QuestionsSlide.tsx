import { FaqList, type FaqGroup } from '@/components/pages/FaqList';
import { Button } from '@/components/ui/Button';
import { HOME_COLS, HomeSlide } from './HomeSlide';

/**
 * Questions: six of the FAQ's own questions (`HOME_QUESTIONS`, texts from the server, the
 * `faq` namespace never goes to the browser), opened one at a time, and the way to all of them.
 */
export function QuestionsSlide({
  items,
  title,
  all,
}: {
  items: FaqGroup['items'];
  title: string;
  all: string;
}) {
  return (
    <HomeSlide id="questions" ruled labelledBy="home-questions">
      <div className={HOME_COLS.side}>
        <h2 id="home-questions" className="type-section m-0 [overflow-wrap:anywhere]">
          {title}
        </h2>
        <Button href="/faq" variant="ghost">
          {all}
        </Button>
      </div>
      <div className={HOME_COLS.main}>
        <FaqList groups={[{ id: 'home', title, items }]} titled={false} />
      </div>
    </HomeSlide>
  );
}

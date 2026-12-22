import { Callout } from '@/shared/ui/index.ts';
import { MESSAGES } from './messages.ts';
import styles from './no-graphics.module.css';

interface NoGraphicsProps {
  readonly onRetry: () => void;
}

/** Takes the place of the map. */
export function NoGraphics({ onRetry }: NoGraphicsProps) {
  return (
    <div className={styles['blocked']}>
      <div className={styles['column']}>
        <Callout
          tone="danger"
          role="alert"
          title={MESSAGES.blockedTitle}
          actions={[{ label: MESSAGES.retry, onPress: onRetry }]}
        >
          {MESSAGES.blockedText}
        </Callout>
        <p className={styles['detail']}>{MESSAGES.blockedDetail}</p>
      </div>
    </div>
  );
}

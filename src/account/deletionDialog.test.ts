import { DeletionBlockedError, type DeletionResult } from './deletion';
import { deletionCopy } from './deletionCopy';
import { confirmDeletion, type AlertButton } from './deletionDialog';

const copy = deletionCopy({ appName: 'Shanks Awareness Training', deviceData: 'your reflections' });

function harness(run: () => Promise<DeletionResult>) {
  const alerts: { title: string; message?: string; buttons?: AlertButton[] }[] = [];
  const alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    alerts.push({ title, message, buttons });
  };
  return { alerts, alert, run: jest.fn(run), onFinished: jest.fn() };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('confirmDeletion (SAT-139)', () => {
  it('asks first; Cancel deletes nothing', () => {
    const h = harness(async () => ({ deviceCleared: true, session: 'anonymous' }));
    confirmDeletion({ ...h, copy });
    expect(h.alerts[0].title).toBe('Delete your data?');
    expect(h.alerts[0].buttons?.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Delete', 'destructive'],
    ]);
    h.alerts[0].buttons?.[0].onPress?.();
    expect(h.run).not.toHaveBeenCalled();
  });

  it('confirmed: deletes, says so and reports the result', async () => {
    const h = harness(async () => ({ deviceCleared: true, session: 'anonymous' }));
    confirmDeletion({ ...h, copy });
    h.alerts[0].buttons?.[1].onPress?.();
    await flush();
    expect(h.run).toHaveBeenCalledTimes(1);
    expect(h.alerts[1]).toEqual({ title: 'Your data is deleted', message: undefined, buttons: undefined });
    expect(h.onFinished).toHaveBeenCalledWith({ deviceCleared: true, session: 'anonymous' });
  });

  it('offline: says nothing was deleted and to try again', async () => {
    const h = harness(async () => {
      throw new DeletionBlockedError('no-session');
    });
    confirmDeletion({ ...h, copy });
    h.alerts[0].buttons?.[1].onPress?.();
    await flush();
    expect(h.alerts[1]).toMatchObject({ title: 'Nothing was deleted', message: copy.blocked('no-session') });
    expect(h.onFinished).toHaveBeenCalledWith(null);
  });

  it('any other failure asks to try again; onFinished is optional', async () => {
    const h = harness(async () => {
      throw new Error('rpc failed');
    });
    confirmDeletion({ alert: h.alert, copy, run: h.run });
    h.alerts[0].buttons?.[1].onPress?.();
    await flush();
    expect(h.alerts[1]).toMatchObject({ title: 'Couldn’t delete', message: copy.failedMessage });
  });
});

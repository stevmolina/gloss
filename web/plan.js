import {Who, server} from './where.js';

const profile = () => JSON.stringify([server(), Who.user?.acct ?? null]);
export const plan = {
  bound: null, occupied:false,
  get connected() { return this.bound === profile(); },
  async run(action, fields = {}) {
    const key = profile();
    const {planAction} = await import('./native.js');
    try {
      const result = await planAction({action, profile:key, ...fields});
      if (key !== profile()) throw Object.assign(new Error(), {code:'cancelled'});
      if ('connected' in result) {
        this.bound = result.connected ? key : null;
        this.occupied = !!result.occupied;
      }
      return result;
    } catch (e) {
      if (key === profile() && e.code === 'reconnect') this.bound = null;
      throw e;
    }
  }
};
export const planMessage = code => ({
  declined:'You didn’t allow it. Sign in again to get answers from ChatGPT.',
  invalid:'Couldn’t check that sign-in. Please try again.',
  limit:'You’ve reached your ChatGPT limit. See Usage in Answers, or try again later.',
  reconnect:'Sign in to ChatGPT again in Answers.',
  unsupported:'Your ChatGPT account can’t be used here.',
  storage:'Couldn’t save your sign-in on this device. Unlock it and try again.',
  busy:'Another sign-in is still going. Try again shortly.',
  cancelled:'Sign-in cancelled.',
  audio:'Type your question to use ChatGPT.'
}[code] || 'ChatGPT isn’t answering. Try again in a moment.');

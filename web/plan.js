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
  declined:'Permission declined. Connect again to allow answers.',
  invalid:'Couldn’t verify this sign-in. Please try again.',
  limit:'ChatGPT usage limit reached. Manage usage in Account or wait for your limit to reset.',
  reconnect:'Reconnect ChatGPT in Account to get answers.',
  unsupported:'ChatGPT access is unavailable for this account.',
  storage:'Couldn’t save access on this device. Unlock it and try again.',
  busy:'An account change is in progress. Try again shortly.',
  cancelled:'Sign-in cancelled.',
  audio:'Type your question to use ChatGPT.'
}[code] || 'ChatGPT is unavailable. Try again in a moment.');

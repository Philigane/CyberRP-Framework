import type { MpClient } from '@cybermp/client-types';

type VoiceApi = {
  isPlayerTalking?: (playerId: number) => unknown;
  isActive?: () => unknown;
  isConnectedToServer?: () => unknown;
};

export function createVoiceProbe(mp: MpClient, log: (message: string, error?: unknown) => void) {
  let timer: ReturnType<typeof setInterval> | undefined;

  function stop() {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  }

  mp.events.on('resourceStop', stop);

  return (args: string[]) => {
    stop();
    const playerId = args[0] === undefined ? mp.network.getLocalPlayerId() : Number(args[0]);
    if (!Number.isSafeInteger(playerId) || playerId <= 0) {
      log('CyberRP: voice probe usage: rpvoiceprobe [player ID]');
      return;
    }

    try {
      const voice = (mp as unknown as { voiceChat?: VoiceApi }).voiceChat;
      if (!voice) {
        log('CyberRP: voice probe mp.voiceChat is unavailable');
        return;
      }

      if (typeof voice.isPlayerTalking !== 'function') {
        log('CyberRP: voice probe isPlayerTalking is unavailable');
        return;
      }
      log('CyberRP: voice probe player=' + playerId +
        ' active=' + String(voice.isActive?.()) + ' connected=' + String(voice.isConnectedToServer?.()));

      const values = {
        quiet: { talking: 0, silent: 0 },
        speech: { talking: 0, silent: 0 },
      };
      const started = Date.now();
      const summary = ({ talking, silent }: typeof values.quiet) =>
        'talking=' + talking + ' silent=' + silent;

      log('CyberRP: voice probe. Stay silent for 4 seconds, then speak when prompted.');
      let prompted = false;
      timer = setInterval(() => {
        const elapsed = Date.now() - started;
        if (elapsed >= 8000) {
          stop();
          log('CyberRP: voice probe result player=' + playerId + ' quiet [' + summary(values.quiet) +
            '] speech [' + summary(values.speech) + ']');
          return;
        }
        if (elapsed >= 4000 && !prompted) {
          prompted = true;
          log('CyberRP: voice probe. Speak now for 4 seconds.');
        }
        try {
          const talking = voice.isPlayerTalking?.(playerId);
          if (typeof talking !== 'boolean') {
            stop();
            log('CyberRP: voice probe stopped; isPlayerTalking returned ' + typeof talking + ' instead of a boolean.');
            return;
          }
          const phase = values[elapsed < 4000 ? 'quiet' : 'speech'];
          phase[talking ? 'talking' : 'silent']++;
        } catch (error) {
          stop();
          log('CyberRP: voice probe isPlayerTalking failed', error);
        }
      }, 500);
    } catch (error) {
      log('CyberRP: voice probe could not inspect mp.voiceChat', error);
    }
  };
}

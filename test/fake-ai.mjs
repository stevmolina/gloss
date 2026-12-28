// Stands in for the model on the simulator check: a first sentence, a pause, then the rest. Usage: node test/fake-ai.mjs (port 9090)
import http from 'node:http'; const say = t => `data: ${JSON.stringify({choices: [{delta: {content: t}}]})}\n\n`;
http.createServer((q, r) => { q.resume(); r.writeHead(200, {'content-type': 'text/event-stream'}); r.write(say('First words of the answer.')); setTimeout(() => r.end(say(' The rest of it.\n---\nWho is speaking here?\nWhy does this matter?') + 'data: [DONE]\n\n'), 6000); }).listen(9090);

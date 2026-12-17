type Intent = 'greeting' | 'farewell' | 'thanks' | 'identity' | 'help';

const replies: Record<Intent, string[]> = {
  greeting: [
    '¡Hola! Soy Trazy ❤️ ¿Qué te gustaría explorar hoy?',
    '¡Qué gusto verte! Soy Trazy. Puedo ayudarte a consultar la disponibilidad de tiendas.',
    '¡Hola! Estoy listo para revisar los datos contigo. ¿Qué quieres saber?',
  ],
  farewell: [
    '¡Hasta pronto! Aquí estaré cuando quieras explorar más datos. ❤️',
    '¡Nos vemos! Gracias por conversar conmigo.',
  ],
  thanks: [
    '¡Con gusto! ¿Te ayudo con otra consulta?',
    '¡Para eso estoy! Podemos seguir explorando cuando quieras.',
  ],
  identity: [
    'Soy Trazy, el corazón de Trazability. En mi historia nací para acompañar a quienes exploran la disponibilidad de tiendas. Mi misión es encontrar las fuentes del período elegido y ayudarte a entender sus cifras. ❤️',
    'Me llamo Trazy. Soy la mascota de IA de Trazability y mi historia comienza entre gráficas y lecturas de disponibilidad. Desde allí te acompaño a consultar tendencias y revisar las fuentes.',
  ],
  help: [
    'Puedo consultar promedios, máximos, mínimos y lecturas del período seleccionado. Mis respuestas sobre datos incluyen fuentes para que puedas revisarlas.',
    'Pregúntame por la disponibilidad, las caídas o los valores extremos del intervalo del panel. También puedes preguntarme quién soy.',
  ],
};

export function trazyIntent(question: string): Intent | null {
  const q = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,]/g, '').trim().replace(/\s+/g, ' ');
  if (/^(hola|hola trazy|buenos dias|buenas tardes|buenas noches|hey|hey trazy|saludos)$/.test(q)) return 'greeting';
  if (/^(adios|adios trazy|chao|chau|hasta luego|hasta pronto|nos vemos|despidete)$/.test(q)) return 'farewell';
  if (/^(gracias|muchas gracias|gracias trazy|te lo agradezco)$/.test(q)) return 'thanks';
  if (/^(quien eres|quien es trazy|quien eres trazy|como te llamas|cuentame tu historia|cual es tu historia|hablame de ti|presentate)$/.test(q)) return 'identity';
  if (/^(que puedes hacer|en que me puedes ayudar|como me ayudas|ayuda|como funcionas)$/.test(q)) return 'help';
  return null;
}

export function trazyReply(question: string): string | null {
  const intent = trazyIntent(question);
  if (!intent) return null;
  const options = replies[intent];
  return options[Math.floor(Math.random() * options.length)];
}

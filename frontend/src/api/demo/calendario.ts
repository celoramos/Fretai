/** Feriados nacionais de data fixa (a API consulta a BrasilAPI; aqui basta para a demonstração). */
export const FERIADOS: Record<string, string> = {
  '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência do Brasil',
  '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Dia da Consciência Negra',
  '12-25': 'Natal',
}
export function verificarData(dataIso: string) {
  const d = new Date(`${dataIso}T12:00:00`)
  const nomeFeriado = FERIADOS[dataIso.slice(5)] ?? null
  const domingo = d.getDay() === 0
  return { data: dataIso, feriado: nomeFeriado != null, nomeFeriado, domingo, diaUtil: !nomeFeriado && !domingo && d.getDay() !== 6 }
}

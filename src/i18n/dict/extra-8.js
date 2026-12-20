// Textos de las mejoras extra (grupo 8)
const L = (en, pt, fr, it, de, ru, ja, zh, ko, tr) => ({ en, pt, fr, it, de, ru, ja, zh, ko, tr });
export default [
  // Fútbol
  ['¡Está lloviendo!', L('It is raining!', 'Está chovendo!', 'Il pleut !', 'Sta piovendo!', 'Es regnet!', 'Идёт дождь!', '雨が降ってきた！', '下雨了！', '비가 와요!', 'Yağmur yağıyor!')],
  ['¡Toque a toque!', L('One-touch passing!', 'Toque a toque!', 'Une-deux en série !', 'Di prima!', 'Direktpassspiel!', 'Игра в касание!', 'ワンタッチパス！', '一脚传球！', '원터치 패스!', 'Pas üstüne pas!')],
  ['¡Pelota de fuego!', L('Fireball!', 'Bola de fogo!', 'Ballon de feu !', 'Palla di fuoco!', 'Feuerball!', 'Огненный мяч!', 'ファイアボール！', '火球！', '불꽃 공!', 'Ateş topu!')],
  ['tu próximo tiro', L('your next shot', 'seu próximo chute', 'ton prochain tir', 'il tuo prossimo tiro', 'dein nächster Schuss', 'твой следующий удар', '次のシュート', '你的下一脚射门', '다음 슛', 'bir sonraki şutun')],
  ['¡Golazo!', L('What a goal!', 'Golaço!', 'Quel but !', 'Che gol!', 'Traumtor!', 'Шикарный гол!', 'スーパーゴール！', '世界波！', '멋진 골!', 'Muhteşem gol!')],
  ['¡Triplete!', L('Hat-trick!', 'Hat-trick!', 'Triplé !', 'Tripletta!', 'Hattrick!', 'Хет-трик!', 'ハットトリック！', '帽子戏法！', '해트트릭!', 'Hat-trick!')],
  ['¡Objetivo cumplido!', L('Goal achieved!', 'Objetivo cumprido!', 'Objectif atteint !', 'Obiettivo raggiunto!', 'Ziel erreicht!', 'Цель выполнена!', '目標達成！', '目标达成！', '목표 달성!', 'Hedef tamam!')],
  ['Hacé 2 goles', L('Score 2 goals', 'Faça 2 gols', 'Marque 2 buts', 'Fai 2 gol', 'Schieße 2 Tore', 'Забей 2 гола', '2ゴールを決める', '进2个球', '2골 넣기', '2 gol at')],
  ['Encadená 5 pases seguidos', L('Chain 5 passes in a row', 'Encadeie 5 passes seguidos', 'Enchaîne 5 passes de suite', 'Concatena 5 passaggi di fila', 'Spiele 5 Pässe hintereinander', 'Сделай 5 передач подряд', '5回連続でパスをつなぐ', '连续传球5次', '연속 5번 패스하기', 'Üst üste 5 pas yap')],
  ['Tirá 4 veces al arco', L('Take 4 shots on goal', 'Chute 4 vezes ao gol', 'Tire 4 fois au but', 'Tira 4 volte in porta', 'Schieße 4 Mal aufs Tor', 'Пробей 4 раза по воротам', 'ゴールに4回シュートする', '射门4次', '골문으로 4번 슛하기', 'Kaleye 4 şut çek')],
  ['Terminá sin recibir goles', L('Finish without conceding', 'Termine sem sofrer gols', 'Termine sans encaisser de but', 'Finisci senza subire gol', 'Beende ohne Gegentor', 'Закончи без пропущенных голов', '無失点で終える', '零封对手', '실점 없이 끝내기', 'Gol yemeden bitir')],
  ['Pases seguidos', L('Passes in a row', 'Passes seguidos', 'Passes de suite', 'Passaggi di fila', 'Pässe in Folge', 'Передач подряд', '連続パス', '连续传球', '연속 패스', 'Üst üste pas')],
  ['Bonus: +{n} monedas', L('Bonus: +{n} coins', 'Bônus: +{n} moedas', 'Bonus : +{n} pièces', 'Bonus: +{n} monete', 'Bonus: +{n} Münzen', 'Бонус: +{n} монет', 'ボーナス：+{n}コイン', '奖励：+{n}金币', '보너스: +{n} 코인', 'Bonus: +{n} madeni para')],
  ['🎯 Objetivo cumplido', L('🎯 Goal achieved', '🎯 Objetivo cumprido', '🎯 Objectif atteint', '🎯 Obiettivo raggiunto', '🎯 Ziel erreicht', '🎯 Цель выполнена', '🎯 目標達成', '🎯 目标达成', '🎯 목표 달성', '🎯 Hedef tamam')],
  ['🎯 Objetivo sin cumplir', L('🎯 Goal not achieved', '🎯 Objetivo não cumprido', '🎯 Objectif manqué', '🎯 Obiettivo non raggiunto', '🎯 Ziel verfehlt', '🎯 Цель не выполнена', '🎯 目標未達成', '🎯 目标未达成', '🎯 목표 실패', '🎯 Hedef tutmadı')],
  ['🏅 ¡Récord de goles!', L('🏅 Goals record!', '🏅 Recorde de gols!', '🏅 Record de buts !', '🏅 Record di gol!', '🏅 Torrekord!', '🏅 Рекорд голов!', '🏅 ゴール記録更新！', '🏅 进球纪录！', '🏅 골 신기록!', '🏅 Gol rekoru!')],
  ['⚽ Récord de goles: {n}', L('⚽ Goals record: {n}', '⚽ Recorde de gols: {n}', '⚽ Record de buts : {n}', '⚽ Record di gol: {n}', '⚽ Torrekord: {n}', '⚽ Рекорд голов: {n}', '⚽ ゴール記録：{n}', '⚽ 进球纪录：{n}', '⚽ 골 기록: {n}', '⚽ Gol rekoru: {n}')],
  // Penales
  ['Hacé 3 goles', L('Score 3 goals', 'Faça 3 gols', 'Marque 3 buts', 'Fai 3 gol', 'Schieße 3 Tore', 'Забей 3 гола', '3ゴールを決める', '进3个球', '3골 넣기', '3 gol at')],
  ['Atajá 2 penales', L('Save 2 penalties', 'Defenda 2 pênaltis', 'Arrête 2 penaltys', 'Para 2 rigori', 'Halte 2 Elfmeter', 'Отбей 2 пенальти', 'PKを2本止める', '扑出2个点球', '페널티 2번 막기', '2 penaltı kurtar')],
  ['Que no se te escape ninguno', L('Do not miss a single one', 'Não deixe escapar nenhum', 'N’en rate aucun', 'Non sbagliarne nemmeno uno', 'Verschieße keinen einzigen', 'Не промахнись ни разу', '1本も外さない', '一个都不能罚丢', '하나도 놓치지 않기', 'Hiçbirini kaçırma')],
  ['Racha', L('Streak', 'Sequência', 'Série', 'Serie', 'Serie', 'Серия', '連続', '连胜', '연속', 'Seri')],
  ['Lluvia', L('Rain', 'Chuva', 'Pluie', 'Pioggia', 'Regen', 'Дождь', '雨', '下雨', '비', 'Yağmur')],
  ['¡Penal de oro!', L('Golden penalty!', 'Pênalti de ouro!', 'Penalty en or !', 'Rigore d’oro!', 'Goldener Elfmeter!', 'Золотой пенальти!', '黄金のPK！', '黄金点球！', '황금 페널티!', 'Altın penaltı!')],
  ['🏅 ¡Récord de racha!', L('🏅 Streak record!', '🏅 Recorde de sequência!', '🏅 Record de série !', '🏅 Record di serie!', '🏅 Serienrekord!', '🏅 Рекорд серии!', '🏅 連続記録更新！', '🏅 连胜纪录！', '🏅 연속 신기록!', '🏅 Seri rekoru!')],
  ['🔥 Mejor racha: {n}', L('🔥 Best streak: {n}', '🔥 Melhor sequência: {n}', '🔥 Meilleure série : {n}', '🔥 Miglior serie: {n}', '🔥 Beste Serie: {n}', '🔥 Лучшая серия: {n}', '🔥 最高連続：{n}', '🔥 最佳连胜：{n}', '🔥 최고 연속: {n}', '🔥 En iyi seri: {n}')],
];

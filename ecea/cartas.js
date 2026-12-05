const CARTAS = [
  {
    "id": "muerte",
    "name": "Muerte",
    "value": -4.9,
    "effect": "Elige a un jugador, ese jugador pone sus cartas boca abajo y tu descartas 1 de las cartas. Si esa carta vale 0 o menos, avanzas 1 casilla.",
    "copies": 1
  },
  {
    "id": "perro",
    "name": "Perro",
    "value": -4.0,
    "effect": "El siguiente jugador pierde su turno.",
    "copies": 1
  },
  {
    "id": "ave-fenix",
    "name": "Ave Fenix",
    "value": -3.3,
    "effect": "Descarta tu mano y roba 3 cartas.",
    "copies": 1
  },
  {
    "id": "gato",
    "name": "Gato",
    "value": -3.0,
    "effect": "Roba 2 cartas.",
    "copies": 1
  },
  {
    "id": "caballo-de-troya",
    "name": "Caballo de Troya",
    "value": -2.6,
    "effect": "Elige a un jugador, ese jugador elige 1 de sus cartas y la descarta.",
    "copies": 1
  },
  {
    "id": "rana-de-la-suerte",
    "name": "Rana de la Suerte",
    "value": -2.0,
    "effect": "Avanza 2 casillas.",
    "copies": 1
  },
  {
    "id": "esclavo",
    "name": "Esclavo",
    "value": -1.0,
    "effect": "Si tienes una carta mayor que 4, puedes mostrarla para avanzar 1 casilla.",
    "copies": 2
  },
  {
    "id": "loco",
    "name": "Loco",
    "value": -0.5,
    "effect": "Elige a un jugador, ambos mostrais 1 de vuestras cartas, la mas alta gana. Ambas cartas son descartadas. El jugador ganador avanza 2 casillas y el perdedor retrocede 1.",
    "copies": 1
  },
  {
    "id": "vagabundo",
    "name": "Vagabundo",
    "value": 0.0,
    "effect": "Compara tu carta mas baja con la carta mas baja de otro jugador, si tu carta es mas baja, avanza 2 casillas.",
    "copies": 3
  },
  {
    "id": "filosofo",
    "name": "Filosofo",
    "value": 0.5,
    "effect": "Elige a un jugador, ambos robais una carta y quereis verla. Si tu carta es mayor que la del otro, roba 1 carta y el otro descarta 1 carta. Si es menor, descartas 1 carta. Si es igual, no pasa nada.",
    "copies": 1
  },
  {
    "id": "nini",
    "name": "Nini",
    "value": 1.0,
    "effect": "Roba 1 carta.",
    "copies": 5
  },
  {
    "id": "influencer",
    "name": "Influencer",
    "value": 2.0,
    "effect": "Compara tu carta mas alta con la carta mas alta del jugador que elijas. El ganador avanza 1 casilla, el perdedor retrocede 1 casilla.",
    "copies": 3
  },
  {
    "id": "camello",
    "name": "Camello",
    "value": 2.1,
    "effect": "Roba 1 carta, descarta 1 carta. Si muestras una carta de -1 o menor, avanza 1 casilla.",
    "copies": 1
  },
  {
    "id": "trabajador",
    "name": "Trabajador",
    "value": 3.0,
    "effect": "Avanza 1 casilla.",
    "copies": 5
  },
  {
    "id": "artesano",
    "name": "Artesano",
    "value": 3.1,
    "effect": "Si estas en la casilla 0, 1, 2 o 3, avanza 2 casillas. Si estas en la 4 o superior, avanza 1.",
    "copies": 1
  },
  {
    "id": "policia",
    "name": "Policia",
    "value": 4.0,
    "effect": "Elige 1 jugador, ese jugador retrocede 1 casilla.",
    "copies": 4
  },
  {
    "id": "detective",
    "name": "Detective",
    "value": 4.7,
    "effect": "Elige a un jugador y una carta, si ese jugador tiene esa carta, la muestra y retrocede 2 casillas.",
    "copies": 1
  },
  {
    "id": "guardaespaldas",
    "name": "Guardaespaldas",
    "value": 4.9,
    "effect": "Hasta tu proximo turno, las cartas del resto de jugadores, no te afectan.",
    "copies": 2
  },
  {
    "id": "abogado",
    "name": "Abogado",
    "value": 5.0,
    "effect": "Intercambia las cartas con otro jugador.",
    "copies": 3
  },
  {
    "id": "banquero",
    "name": "Banquero",
    "value": 5.9,
    "effect": "Si la ultima carta jugada es igual o mayor que 7, avanzas 2 casillas.",
    "copies": 1
  },
  {
    "id": "musico",
    "name": "Musico",
    "value": 6.0,
    "effect": "Roba 2 cartas y descarta 2 cartas.",
    "copies": 2
  },
  {
    "id": "sacerdote",
    "name": "Sacerdote",
    "value": 6.2,
    "effect": "Elige un jugador, si ese jugador tiene 2 o mas cartas, las ensena al resto de jugadores.",
    "copies": 1
  },
  {
    "id": "arlequin",
    "name": "Arlequin",
    "value": 6.4,
    "effect": "Roba 2 cartas y descarta 1.",
    "copies": 1
  },
  {
    "id": "futbolista",
    "name": "Futbolista",
    "value": 6.7,
    "effect": "Descarta 1 carta para avanzar 2 casillas.",
    "copies": 1
  },
  {
    "id": "capo",
    "name": "Capo",
    "value": 7.0,
    "effect": "Avanzas 1 casilla. Elige un jugador, el jugador elegido retrocede 1 casilla.",
    "copies": 2
  },
  {
    "id": "politico",
    "name": "Politico",
    "value": 8.0,
    "effect": "Un jugador, (puedes ser tu), descarta sus cartas y roba la misma cantidad. Avanzas 1 casilla.",
    "copies": 1
  },
  {
    "id": "sectario",
    "name": "Sectario",
    "value": 9.0,
    "effect": "Elige un jugador y mira sus cartas, puedes intercambiar tus cartas por las suyas. Avanzas 1 casilla.",
    "copies": 1
  },
  {
    "id": "titan",
    "name": "Titan",
    "value": 10.0,
    "effect": "Si un jugador usa un efecto contigo, puedes usar esta carta en su turno para cancelar el efecto. (No cuenta como carta jugada en tu turno.)",
    "copies": 1
  },
  {
    "id": "astronauta",
    "name": "Astronauta",
    "value": 10.5,
    "effect": "Avanza 1 casilla. Si estas en la casilla 8 o superior, roba 1 carta.",
    "copies": 1
  },
  {
    "id": "mago",
    "name": "Mago",
    "value": 11.0,
    "effect": "(Puedes jugar esta carta en cualquier momento sin que cuente para tu turno). Elige a un jugador, ese jugador no roba en su proxima fase de robar.",
    "copies": 1
  },
  {
    "id": "arcangel",
    "name": "Arcangel",
    "value": 12.0,
    "effect": "Avanza 1 casilla. Roba 3 cartas y descarta 2.",
    "copies": 1
  },
  {
    "id": "semidios",
    "name": "Semidios",
    "value": 13.0,
    "effect": "Avanza 1 casilla. Repite tu turno.",
    "copies": 1
  },
  {
    "id": "ojo-que-todo-lo-ve",
    "name": "Ojo que todo lo ve",
    "value": 13.9,
    "effect": "Avanza 1 casilla. Mira las cartas de todos los jugadores.",
    "copies": 1
  }
];

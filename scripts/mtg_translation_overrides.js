const TRANSLATION_OVERRIDES = {
  Forest: {
    source: "manual-scryfall-basic-land",
    lang: "zhs",
    note: "Basic land name checked against zhs printed land subtype terminology.",
    zh: {
      name: "树林",
      typeLine: "基本地 — 树林",
      text: "（{T}：加{G}。）"
    }
  },
  Island: {
    source: "manual-scryfall-basic-land",
    lang: "zhs",
    note: "Basic land name checked against zhs printed land subtype terminology.",
    zh: {
      name: "海岛",
      typeLine: "基本地 — 海岛",
      text: "（{T}：加{U}。）"
    }
  },
  Mountain: {
    source: "manual-scryfall-basic-land",
    lang: "zhs",
    note: "Basic land name checked against zhs printed land subtype terminology.",
    zh: {
      name: "山脉",
      typeLine: "基本地 — 山脉",
      text: "（{T}：加{R}。）"
    }
  },
  Plains: {
    source: "manual-scryfall-basic-land",
    lang: "zhs",
    note: "Basic land name checked against zhs printed land subtype terminology.",
    zh: {
      name: "平原",
      typeLine: "基本地 — 平原",
      text: "（{T}：加{W}。）"
    }
  },
  Wear: {
    source: "scryfall-zhs-face-fix",
    lang: "zhs",
    sourceSet: "cmr",
    sourceCollectorNumber: "456",
    note: "Corrects split-card face labels where one Scryfall print repeats the combined card name on both faces.",
    zh: {
      name: "Wear // Tear",
      typeLine: "Wear\n瞬间\n//\nTear\n瞬间",
      text: "Wear\n消灭目标神器。\n融咒（你可以从你手上单独施放此牌任一边或一同施放两边。）\n//\nTear\n消灭目标结界。\n融咒（你可以从你手上单独施放此牌任一边或一同施放两边。）"
    }
  },
  "Ghost Vacuum": {
    source: "manual-glossary",
    lang: "zhs",
    note: "No zhs/zht print found; translated from English oracle with MTG terminology audit.",
    zh: {
      name: "鬼魂吸尘器",
      typeLine: "神器",
      text: "{T}：放逐目标坟墓场中的牌。\n{6}，{T}，牺牲此神器：将所有以此神器放逐的生物牌在你的操控下放进战场，且其上各有一个飞行指示物。它们每个均为1/1精怪，且保留原有类别。只能于法术时机起动。"
    }
  },
  "Voice of Victory": {
    source: "manual-glossary",
    lang: "zhs",
    note: "No zhs/zht print found; Mobilize checked against Chinese rules terminology.",
    zh: {
      name: "胜利之音",
      typeLine: "生物 — 人类／诗人",
      text: "动员2（每当此生物攻击时，派出两个已横置且正进行攻击的1/1红色战士衍生生物。在下一个结束步骤开始时将它们牺牲。）\n你的对手不能在你的回合中施放咒语。"
    }
  },
  "Pinnacle Emissary": {
    source: "cnwizards-eoe-release-notes",
    lang: "zhs",
    note: "Name and rules text checked against the official Edge of Eternities Chinese release notes.",
    zh: {
      name: "天顶盟密使",
      typeLine: "神器生物 — 机器人",
      text: "每当你施放神器咒语时，派出一个1/1无色奴兽衍生神器生物，且具有飞行与「此衍生物只能阻挡具飞行异能的生物。」\n跃迁{U/R}（你可以支付跃迁费用来从手上施放此牌。在下一个结束步骤开始时放逐此生物，过了该回合后，便可再从放逐区施放之。）"
    }
  },
  "Weapons Manufacturing": {
    source: "manual-glossary",
    lang: "zhs",
    note: "No zhs/zht print found; translated from English oracle with EOE artifact-token terminology.",
    zh: {
      name: "武器制造",
      typeLine: "结界",
      text: "每当一个由你操控且非衍生物的神器进战场时，派出一个名为「弹药」的无色神器衍生物，且具有「当此衍生物离开战场时，它对任意一个目标造成2点伤害。」"
    }
  },
  Cat: {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "Token translated from subtype terminology.",
    zh: {
      name: "猫",
      typeLine: "衍生生物 — 猫",
      text: ""
    }
  },
  "City's Blessing": {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "City's Blessing is a player designation; local image is a helper card.",
    zh: {
      name: "黄金城祝福",
      typeLine: "辅助用牌",
      text: "（此辅助用牌代表你已得到黄金城祝福。）"
    }
  },
  Construct: {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "Token translated from subtype terminology.",
    zh: {
      name: "组构体",
      typeLine: "衍生神器生物 — 组构体",
      text: ""
    }
  },
  Copy: {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "Helper token translated from official token preview wording.",
    zh: {
      name: "复制品",
      typeLine: "衍生物",
      text: "（此衍生物可用来代表一个为永久物之复制品的衍生物。）"
    }
  },
  Drone: {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "Drone subtype and flying/blocking text checked against EOE Chinese release notes.",
    zh: {
      name: "奴兽",
      typeLine: "衍生神器生物 — 奴兽",
      text: "飞行\n此衍生物只能阻挡具飞行异能的生物。"
    }
  },
  "Goblin Shaman": {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "Token translated from subtype terminology and Treasure wording.",
    zh: {
      name: "鬼怪／祭师",
      typeLine: "衍生生物 — 鬼怪／祭师",
      text: "每当此生物攻击时，派出一个珍宝衍生物。"
    }
  },
  Munitions: {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "EOE artifact token created by Weapons Manufacturing.",
    zh: {
      name: "弹药",
      typeLine: "衍生神器",
      text: "当此衍生物离开战场时，它对任意一个目标造成2点伤害。"
    }
  },
  Treasure: {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "Predefined Treasure token wording.",
    zh: {
      name: "珍宝",
      typeLine: "衍生神器 — 珍宝",
      text: "{T}，牺牲此神器：加一点任意颜色的法术力。"
    }
  },
  Warrior: {
    source: "manual-glossary-token",
    lang: "zhs",
    note: "Token translated from subtype terminology.",
    zh: {
      name: "战士",
      typeLine: "衍生生物 — 战士",
      text: ""
    }
  }
};

const REVIEW_SOURCE_URLS = [
  "https://www.cnwizards.com/intro/glossary",
  "https://www.cnwizards.com/intro/spell",
  "https://www.cnwizards.com/article/49527",
  "https://www.cnwizards.com/article/54287",
  "https://wiki.mtgjudge.cn/cr%3Aglossarycn",
  "https://wiki.mtgjudge.cn/cr%3A7",
  "https://scryfall.com/docs/api"
];

module.exports = {
  REVIEW_SOURCE_URLS,
  TRANSLATION_OVERRIDES
};

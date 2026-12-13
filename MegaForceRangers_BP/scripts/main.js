import { world, system, ItemStack, EquipmentSlot } from "@minecraft/server";

const MORPHERS = {
  "megaforce:mega_morpher": {
    label: "Mega",
    suits: {
      red: "megaforce:mega_red",
      blue: "megaforce:mega_blue",
      yellow: "megaforce:mega_yellow",
      pink: "megaforce:mega_pink",
      black: "megaforce:mega_black"
    }
  },
  "megaforce:legendary_morpher": {
    label: "Super Mega",
    suits: {
      red: "megaforce:super_mega_red",
      blue: "megaforce:super_mega_blue",
      yellow: "megaforce:super_mega_yellow",
      pink: "megaforce:super_mega_pink",
      black: "megaforce:super_mega_black"
    }
  }
};

const SUIT_IDS = new Set(
  Object.values(MORPHERS).flatMap((m) => Object.values(m.suits))
);

const SUIT_COLORS = {
  red: "minecraft:basic_flame_particle",
  blue: "minecraft:blue_flame_particle",
  yellow: "minecraft:large_explosion",
  pink: "minecraft:redstone_wire_dust_particle",
  black: "minecraft:sonic_explosion"
};

const SNEAK_COLORS = ["red", "blue", "yellow", "pink", "black"];

function getSuit(player) {
  const id = player.getDynamicProperty("megaforce:suit");
  return typeof id === "string" ? id : null;
}

function setSuit(player, id) {
  player.setDynamicProperty("megaforce:suit", id);
}

function getColor(suitId) {
  for (const c of SNEAK_COLORS) if (suitId.includes(c)) return c;
  return "red";
}

function isSuper(suitId) {
  return suitId.startsWith("megaforce:super_mega");
}

function fx(player, colorKey) {
  const dim = player.dimension;
  const loc = player.location;
  const particle = SUIT_COLORS[colorKey];
  for (let i = 0; i < 5; i++) {
    system.runTimeout(() => {
      try {
        dim.spawnParticle(particle, { x: loc.x, y: loc.y + 1, z: loc.z });
        dim.spawnParticle("minecraft:sonic_explosion", {
          x: loc.x,
          y: loc.y + 1,
          z: loc.z
        });
      } catch (e) {}
    }, i * 2);
  }
}

function applyEffects(player, suitId) {
  const sup = isSuper(suitId);
  const amp = sup ? 2 : 1;
  try {
    player.addEffect("resistance", 130, { amplifier: amp, showParticles: false });
    player.addEffect("strength", 130, { amplifier: amp, showParticles: false });
    player.addEffect("speed", 130, { amplifier: sup ? 1 : 0, showParticles: false });
    if (sup) {
      player.addEffect("regeneration", 130, { amplifier: 0, showParticles: false });
    }
  } catch (e) {}
}

function clearEffects(player) {
  for (const e of ["resistance", "strength", "speed", "regeneration"]) {
    try {
      player.removeEffect(e);
    } catch (err) {}
  }
}

function equipArmor(player, suitId) {
  const equippable = player.getComponent("minecraft:equippable");
  if (!equippable) return;
  const pieces = isSuper(suitId)
    ? ["minecraft:netherite_helmet", "minecraft:netherite_chestplate", "minecraft:netherite_leggings", "minecraft:netherite_boots"]
    : ["minecraft:diamond_helmet", "minecraft:diamond_chestplate", "minecraft:diamond_leggings", "minecraft:diamond_boots"];
  const slots = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];
  pieces.forEach((id, i) => {
    try {
      equippable.setEquipment(slots[i], new ItemStack(id, 1));
    } catch (e) {}
  });
}

function unequipArmor(player) {
  const equippable = player.getComponent("minecraft:equippable");
  if (!equippable) return;
  const slots = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];
  for (const s of slots) {
    try {
      equippable.setEquipment(s, undefined);
    } catch (e) {}
  }
}

function morphPlayer(player, morpherId) {
  const config = MORPHERS[morpherId];
  if (!config) return;
  let color = player.getDynamicProperty("megaforce:color_pref");
  if (typeof color !== "string" || !config.suits[color]) color = "red";
  const suitId = config.suits[color];
  setSuit(player, suitId);
  equipArmor(player, suitId);
  applyEffects(player, suitId);
  fx(player, color);
  player.onScreenDisplay.setActionBar(`${config.label} Mode Active!`);
  player.sendMessage(
    `It's Morphin Time! You are the ${color.toUpperCase()} ${config.label} Ranger!`
  );
}

function unMorph(player) {
  setSuit(player, undefined);
  clearEffects(player);
  unequipArmor(player);
  player.onScreenDisplay.setActionBar("Morph de-activated");
}

function summonMegazord(player) {
  const suit = getSuit(player);
  if (!suit) {
    player.sendMessage("You must be morphed to summon the MegaZord!");
    return;
  }
  const dim = player.dimension;
  const loc = player.location;
  try {
    const zord = dim.spawnEntity("megaforce:megazord", {
      x: loc.x + 2,
      y: loc.y,
      z: loc.z + 2
    });
    zord.nameTag = "MegaZord";
    fx(player, getColor(suit));
    player.sendMessage("MegaZord combining sequence complete!");
  } catch (e) {
    player.sendMessage("MegaZord summon failed.");
  }
}

function useBlaster(player) {
  const dim = player.dimension;
  const dir = player.getViewDirection();
  const eye = { x: player.location.x, y: player.location.y + 1.5, z: player.location.z };
  const target = player.getEntitiesFromViewDirection({ maxDistance: 32 })[0];
  try {
    dim.spawnParticle("minecraft:sonic_explosion", {
      x: eye.x + dir.x * 2,
      y: eye.y + dir.y * 2,
      z: eye.z + dir.z * 2
    });
    if (target && target.entity) {
      target.entity.applyDamage(8);
      target.entity.applyKnockback(dir.x, dir.z, 1.5, 0.6);
    }
  } catch (e) {}
}

world.afterEvents.itemUse.subscribe((ev) => {
  const player = ev.source;
  const item = ev.itemStack;
  if (!player || player.typeId !== "minecraft:player" || !item) return;
  const id = item.typeId;
  if (MORPHERS[id]) {
    if (getSuit(player)) {
      unMorph(player);
    } else {
      morphPlayer(player, id);
    }
    return;
  }
  if (id === "megaforce:megazord_summoner") {
    summonMegazord(player);
    return;
  }
  if (id === "megaforce:phoenix_blaster") {
    useBlaster(player);
    return;
  }
  if (id === "megaforce:dragon_sword" || id === "megaforce:snake_axe") {
    const suit = getSuit(player);
    if (suit) {
      player.addEffect("strength", 130, { amplifier: isSuper(suit) ? 2 : 1, showParticles: false });
      player.onScreenDisplay.setActionBar(isSuper(suit) ? "Super Mega Strike!" : "Mega Strike!");
    }
  }
});

// Color selection: sneak + use morpher cycles red > blue > yellow > pink > black
world.beforeEvents.itemUse.subscribe((ev) => {
  const player = ev.source;
  const item = ev.itemStack;
  if (!player || player.typeId !== "minecraft:player" || !item) return;
  if (!MORPHERS[item.typeId]) return;
  if (!player.isSneaking) return;
  let color = player.getDynamicProperty("megaforce:color_pref");
  if (typeof color !== "string") color = "red";
  const next = SNEAK_COLORS[(SNEAK_COLORS.indexOf(color) + 1) % SNEAK_COLORS.length];
  player.setDynamicProperty("megaforce:color_pref", next);
  player.onScreenDisplay.setActionBar(`Ranger color selected: ${next}`);
});

// Keep suit effects alive while morphed
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    const suit = getSuit(player);
    if (suit) {
      applyEffects(player, suit);
    }
  }
}, 100);

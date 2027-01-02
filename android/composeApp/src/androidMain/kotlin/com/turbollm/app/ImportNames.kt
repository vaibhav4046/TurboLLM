package com.turbollm.app

import java.io.File
import java.util.Locale

private val SPLIT_PART = Regex("""^(.*)-(\d{5})-of-(\d{5})\.gguf$""", RegexOption.IGNORE_CASE)

/** Where an import of [name] goes: `name`, or `name-2.ext`, `name-3.ext`… when a different file already has it. A part of
 *  a split GGUF cannot take another name, because llama.cpp finds the other parts by it: null when its name is in use,
 *  as writing it there would destroy the model that has it. */
internal fun importTarget(dir: File, name: String): File? {
    val first = File(dir, name)
    if (!first.exists()) return first
    if (SPLIT_PART.matches(name)) return null
    val dot = name.lastIndexOf('.')
    val stem = name.substring(0, dot)
    val ext = name.substring(dot)
    return generateSequence(2) { it + 1 }.map { File(dir, "$stem-$it$ext") }.first { !it.exists() }
}

/** What to tell the user about each imported model that lacks a part: a split GGUF (`name-00001-of-00003.gguf`) loads
 *  only with every part present. */
internal fun missingSplitParts(dir: File, imported: List<String>): List<String> {
    val sets = imported.mapNotNull { SPLIT_PART.matchEntire(it) }.associate { m ->
        m.groupValues[1] to m.groupValues[3].toInt()
    }
    return sets.mapNotNull { (stem, total) ->
        val missing = (1..total).filter { !File(dir, splitPartName(stem, it, total)).exists() }
        if (missing.isEmpty()) null
        else "$stem is split into $total parts and part${if (missing.size == 1) "" else "s"} " +
            "${missing.joinToString(", ")} ${if (missing.size == 1) "is" else "are"} missing: import all of them"
    }
}

/** Locale.ROOT: in Arabic, Persian or Bengali the phone's own digits would name no file. The stem is an argument, not
 *  part of the format: a name may hold a `%`. */
private fun splitPartName(stem: String, part: Int, total: Int): String =
    String.format(Locale.ROOT, "%s-%05d-of-%05d.gguf", stem, part, total)

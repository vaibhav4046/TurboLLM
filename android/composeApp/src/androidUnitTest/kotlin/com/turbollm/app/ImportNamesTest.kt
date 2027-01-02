package com.turbollm.app

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.Locale

class ImportNamesTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val locale = Locale.getDefault()

    @After
    fun restoreLocale() = Locale.setDefault(locale)

    private fun existing(vararg names: String) = names.forEach { File(folder.root, it).writeText(it) }

    @Test
    fun `a free name is used as it is`() {
        assertEquals("model.gguf", importTarget(folder.root, "model.gguf")?.name)
        assertEquals("big-00001-of-00002.gguf", importTarget(folder.root, "big-00001-of-00002.gguf")?.name)
    }

    @Test
    fun `a name in use gets the next free number`() {
        existing("model.gguf", "model-2.gguf")
        assertEquals("model-3.gguf", importTarget(folder.root, "model.gguf")?.name)
    }

    @Test
    fun `a split part whose name is in use has nowhere to go, so the model that has it is kept`() {
        existing("big-00001-of-00002.gguf")
        assertNull(importTarget(folder.root, "big-00001-of-00002.gguf"))
    }

    @Test
    fun `a complete split model is not reported, whatever digits the phone's language writes`() {
        existing("big-00001-of-00002.gguf", "big-00002-of-00002.gguf")
        for (language in listOf("en-US", "ar-EG", "fa-IR", "bn-BD")) {
            Locale.setDefault(Locale.forLanguageTag(language))
            assertEquals(language, emptyList<String>(), missingSplitParts(folder.root, listOf("big-00001-of-00002.gguf")))
        }
    }

    @Test
    fun `a missing part is named, for a model whose name holds a percent sign too`() {
        existing("My%20Model-00001-of-00003.gguf", "My%20Model-00003-of-00003.gguf")
        assertEquals(
            listOf("My%20Model is split into 3 parts and part 2 is missing: import all of them"),
            missingSplitParts(folder.root, listOf("My%20Model-00001-of-00003.gguf")),
        )
    }
}

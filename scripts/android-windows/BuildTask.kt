import java.io.File
import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.TaskAction

// Local Windows build: the Tauri CLI creates symbolic links for the native
// library and the frontend assets, which Windows rejects without Developer
// Mode. `node scripts/android-prepare-assets.mjs` prebuilds the library and
// copies both into the project; this task only verifies the library is in
// place instead of invoking the CLI again.
open class BuildTask : DefaultTask() {
    @Input
    var rootDirRel: String? = null
    @Input
    var target: String? = null
    @Input
    var release: Boolean? = null

    @TaskAction
    fun assemble() {
        val abi = when (target) {
            "aarch64" -> "arm64-v8a"
            "armv7" -> "armeabi-v7a"
            "i686" -> "x86"
            "x86_64" -> "x86_64"
            else -> throw GradleException("Unsupported Android target: $target")
        }
        val library = File(project.projectDir, "src/main/jniLibs/$abi/libbilimusic_lib.so")
        if (!library.exists()) {
            throw GradleException(
                "Missing $library. Run `node scripts/android-prepare-assets.mjs` after building " +
                    "the Rust library for $target."
            )
        }
        logger.lifecycle("Using prebuilt native library ${library} (${library.length()} bytes)")
    }
}

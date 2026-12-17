# Template for Formula/agent-monitor.rb, which publish.yml regenerates on every
# release (version and tarball checksums filled in). The formula lives in this repo so
# it can be tapped directly:
#   brew tap roylet-gs/agent-monitor https://github.com/roylet-gs/agent-monitor
#   brew install agent-monitor
class AgentMonitor < Formula
  desc "Terminal dashboard for Claude Code agents across git worktrees"
  homepage "https://github.com/roylet-gs/agent-monitor"
  version "2.1.90"

  on_macos do
    on_arm do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.90/agent-monitor-v2.1.90-darwin-arm64.tar.gz"
      sha256 "485b72c519986cea90695c2f8e48728edeae989cc56abd0b8a9a7ef9e72f8bcd"
    end
    on_intel do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.90/agent-monitor-v2.1.90-darwin-x64.tar.gz"
      sha256 "00da4f538748c4bf9a71056ab6caf38c5a6ad42353f7817a1c7f856169de2a6c"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.90/agent-monitor-v2.1.90-linux-arm64.tar.gz"
      sha256 "b6d89619052dfcaeaddbd2836dedc61d272c7048d85dd24ad6fe298b33ab3a10"
    end
    on_intel do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.90/agent-monitor-v2.1.90-linux-x64.tar.gz"
      sha256 "6bc68c6994ed68492bb41953b642f336a8a0505dc1ed08cba8016486fdf00a84"
    end
  end

  def install
    bin.install "am", "am-tui", "am-hook"
  end

  def caveats
    "Run `am hooks install` once so Claude Code reports agent status to am."
  end

  test do
    assert_match "am-hook", shell_output("#{bin}/am-hook --version")
  end
end

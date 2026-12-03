# Template for Formula/agent-monitor.rb, which publish.yml regenerates on every
# release (version and tarball checksums filled in). The formula lives in this repo so
# it can be tapped directly:
#   brew tap roylet-gs/agent-monitor https://github.com/roylet-gs/agent-monitor
#   brew install agent-monitor
class AgentMonitor < Formula
  desc "Terminal dashboard for Claude Code agents across git worktrees"
  homepage "https://github.com/roylet-gs/agent-monitor"
  version "2.1.88"

  on_macos do
    on_arm do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.88/agent-monitor-v2.1.88-darwin-arm64.tar.gz"
      sha256 "e53d6e48b2013e83eb6f22f484a19e7143a8518f636b97f378c3d460503144fc"
    end
    on_intel do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.88/agent-monitor-v2.1.88-darwin-x64.tar.gz"
      sha256 "b4f2ec48311211c414d5a7fca000e4e91fcf66669599d9df5d77c1982465777d"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.88/agent-monitor-v2.1.88-linux-arm64.tar.gz"
      sha256 "7e26aba091e13a6ad1cd235624398b4d9551ffc78476c7bd22a6aff5d5a7f613"
    end
    on_intel do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.88/agent-monitor-v2.1.88-linux-x64.tar.gz"
      sha256 "19a605bd7e9157d266daedabcf7de0aa3e37cf412e4a6ac996a75a13af9ca453"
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

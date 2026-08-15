sed -i 's/Bot, Activity, Radio, Award/Bot, Activity, Radio, Award, Terminal/g' src/components/views/AdminGamesControlView.tsx

sed -i "/const handleExecuteAdvancedCommand = (cmdTitle: string) => {/i \\
  const handleExecuteSupremeCommand = async (commandName: string) => {\\
    if (!reason.trim()) {\\
      setMessage({ text: 'Error: Mandatory Audit Reason is required for God Mode actions.', type: 'error' });\\
      return;\\
    }\\
    try {\\
      const res = await apiFetch('/api/admin/supreme-command', {\\
        method: 'POST',\\
        headers: { 'Content-Type': 'application/json' },\\
        body: JSON.stringify({ command: commandName, reason })\\
      });\\
      const data = await res.json();\\
      if (!res.ok) throw new Error(data.error || 'Supreme command failed');\\
      setMessage({ text: \\\`[ADMIN++ GOD MODE] Executed: \\\${commandName} successfully!\\\`, type: 'success' });\\
    } catch (err: any) {\\
      setMessage({ text: err.message || 'Error executing supreme command', type: 'error' });\\
    }\\
  };\\
" src/components/views/AdminGamesControlView.tsx
